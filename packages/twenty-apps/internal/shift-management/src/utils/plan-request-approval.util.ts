import { type RequestMessage } from '../types/request-message';
import { type RequestPatch, type RequestPlan } from '../types/request-plan';
import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { applyAttendanceEdit } from './apply-attendance-edit.util';
import { readFreedSpan } from './build-open-segments.util';
import {
  planCoverNeededNotices,
  planLeaveCoveredNotice,
  planRequestDecidedNotice,
} from './build-request-notification.util';
import {
  buildSegmentDraft,
  buildWholeRowPiece,
  getRootShiftId,
  planTakeoverSplit,
} from './plan-takeover-split.util';
import { readLandedApproval, readRowSpan } from './read-landed-approval.util';
import { isActiveAssignment } from './registration-rows.util';
import {
  doWindowsOverlap,
  getWindowInstants,
  isWindowInside,
  type MinuteWindow,
  readWindowInSegment,
  type TimeWindow,
} from './segment-window.util';
import {
  checkAttendanceEditable,
  validateAttendancePunches,
} from './validate-attendance-edit.util';
import { hasSwapBlockingHistory } from './validate-request-create.util';

export type RequestDecision =
  | ({ ok: true } & RequestPlan)
  | { ok: false; error: RequestMessage };

type ApprovalSettings = Pick<
  ShiftSettings,
  'takeoverMinHours' | 'lateAfterMinutes' | 'earlyCheckOutToleranceMinutes'
>;

type ApprovalContext = {
  request: ShiftRequestRow;
  parentLeave: ShiftRequestRow | null;
  rows: ShiftRow[];
  // A manager's "Sửa giờ" on an attendance fix; undefined keeps the proposal.
  attendance: { checkInAt?: string | null; checkOutAt?: string | null } | null;
  memberNames: ReadonlyMap<string, string | null>;
  settings: ApprovalSettings;
  actorMemberId: string | null;
  reviewNote: string | null;
  now: Date;
};

// Resuming an approval whose writes partly landed: it was decided before its
// window started, so the start no longer refuses it.
type PlanningContext = ApprovalContext & { isResuming: boolean };

const OPEN_STATUSES = ['OPEN', 'UNFILLED'];

const fail = (message: string): RequestDecision => ({
  ok: false,
  error: { message },
});

export const buildReviewPatch = ({
  request,
  status,
  actorMemberId,
  reviewNote,
  now,
}: {
  request: Pick<ShiftRequestRow, 'id' | 'requestType' | 'status'>;
  status: string;
  actorMemberId: string | null;
  reviewNote: string | null;
  now: Date;
}): RequestPatch => ({
  entity: 'shiftRequest',
  id: request.id,
  data: {
    status,
    reviewerId: actorMemberId,
    reviewedAt: now.toISOString(),
    reviewNote,
  },
  summary: `${request.requestType ?? 'Request'} ${request.status} -> ${status}`,
  oldValue: { status: request.status },
});

const readRequestWindow = (
  request: Pick<ShiftRequestRow, 'segmentStartTime' | 'segmentEndTime'>,
): TimeWindow | null =>
  request.segmentStartTime === null || request.segmentEndTime === null
    ? null
    : { startTime: request.segmentStartTime, endTime: request.segmentEndTime };

const findContainer = (
  candidates: ShiftRow[],
  window: TimeWindow,
): { row: ShiftRow; span: MinuteWindow; claimWindow: MinuteWindow } | null => {
  for (const row of candidates) {
    const span = readRowSpan(row);
    const claimWindow =
      span === null ? null : readWindowInSegment(span, window);

    if (
      span !== null &&
      claimWindow !== null &&
      isWindowInside(claimWindow, span)
    ) {
      return { row, span, claimWindow };
    }
  }

  return null;
};

const hasStarted = (
  row: ShiftRow,
  span: MinuteWindow,
  window: MinuteWindow,
  now: Date,
): boolean =>
  Date.parse(
    getWindowInstants({
      segment: span,
      segmentStartsAt: row.startsAt ?? '',
      window,
    }).startsAt,
  ) <= now.getTime();

// Splits `container` for a substitute (or for nobody) and plans the notices
// of the pieces that are still open.
const planSplit = ({
  container,
  window,
  substituteId,
  requestId,
  openRequestId,
  dedupeKey,
  context,
}: {
  container: ShiftRow;
  window: TimeWindow | null;
  substituteId: string | null;
  requestId: string | null;
  openRequestId: string | null;
  dedupeKey: string;
  context: ApprovalContext;
}): RequestPlan => {
  const split = planTakeoverSplit({
    original: container,
    window,
    substituteId,
    requestId,
    openRequestId,
    takeoverMinHours: context.settings.takeoverMinHours,
    now: context.now,
  });

  return {
    patches: [
      {
        entity: 'shift',
        id: split.cancel.id,
        data: split.cancel.data,
        summary: `Split ${container.templateCode ?? container.name} ${container.date} through a request`,
        oldValue: {
          status: container.status,
          memberId: container.memberId,
          needsCover: container.needsCover,
        },
      },
    ],
    creates: split.create,
    notifications: planCoverNeededNotices({
      shift: container,
      linkShiftId: getRootShiftId(container),
      pieces: split.openPieces,
      dedupeKey,
      actorMemberId: context.actorMemberId,
    }),
    touchedDates: [container.date],
  };
};

const approveClaim = (context: PlanningContext): RequestDecision => {
  const { request, parentLeave, rows, now, isResuming } = context;
  const window = readRequestWindow(request);
  const substituteId = request.requesterId;

  if (window === null || substituteId === null) {
    return fail('This request has no window to approve.');
  }

  const claimPatches: RequestPatch[] = [
    buildReviewPatch({ ...context, request, status: 'APPROVED' }),
  ];
  const decidedNotice = (shift: ShiftRow) =>
    planRequestDecidedNotice({
      request,
      shift,
      isApproved: true,
      note: context.reviewNote,
      recipients: [substituteId],
      actorMemberId: context.actorMemberId,
    });

  if (parentLeave !== null) {
    if (!['OPEN_FOR_COVER', 'APPROVED'].includes(parentLeave.status)) {
      return fail('This leave request is no longer open for cover.');
    }

    const candidates = rows.filter(
      (row) =>
        (row.id === parentLeave.shiftId &&
          row.requestId === parentLeave.id &&
          row.needsCover &&
          row.memberId === parentLeave.requesterId &&
          isActiveAssignment(row)) ||
        (row.requestId === parentLeave.id &&
          row.memberId === null &&
          OPEN_STATUSES.includes(row.status)),
    );
    const found = findContainer(candidates, window);

    if (found === null) {
      return fail('This window is no longer open.');
    }

    if (
      !isResuming &&
      hasStarted(found.row, found.span, found.claimWindow, now)
    ) {
      return fail('This window has already started.');
    }

    const plan = planSplit({
      container: found.row,
      window,
      substituteId,
      requestId: request.id,
      openRequestId: parentLeave.id,
      dedupeKey: `cover-needed:${request.id}`,
      context,
    });

    return {
      ok: true,
      ...plan,
      patches: [
        ...plan.patches,
        ...claimPatches,
        ...(parentLeave.status === 'OPEN_FOR_COVER'
          ? [
              buildReviewPatch({
                ...context,
                request: parentLeave,
                status: 'APPROVED',
              }),
            ]
          : []),
      ],
      notifications: [
        decidedNotice(found.row),
        planLeaveCoveredNotice({
          leave: parentLeave,
          shift: found.row,
          substituteName: context.memberNames.get(substituteId) ?? null,
          window,
          claimId: request.id,
          actorMemberId: context.actorMemberId,
        }),
        ...plan.notifications,
      ],
    };
  }

  const row = rows.find((candidate) => candidate.id === request.shiftId);

  if (row === undefined) {
    return fail('This window is no longer open.');
  }

  if (row.memberId === null && OPEN_STATUSES.includes(row.status)) {
    const found = findContainer([row], window);

    if (found === null) {
      return fail('This window is no longer open.');
    }

    if (!isResuming && hasStarted(row, found.span, found.claimWindow, now)) {
      return fail('This window has already started.');
    }

    const plan = planSplit({
      container: row,
      window,
      substituteId,
      requestId: request.id,
      openRequestId: row.requestId,
      dedupeKey: `cover-needed:${request.id}`,
      context,
    });

    return {
      ok: true,
      ...plan,
      patches: [...plan.patches, ...claimPatches],
      notifications: [decidedNotice(row), ...plan.notifications],
    };
  }

  const freed = readFreedSpan(row, rows);
  const span = readRowSpan(row);
  const claimWindow = span === null ? null : readWindowInSegment(span, window);

  if (
    freed === null ||
    span === null ||
    claimWindow === null ||
    !isWindowInside(claimWindow, freed.window) ||
    freed.taken.some((taken) => doWindowsOverlap(taken.window, claimWindow))
  ) {
    return fail('This window is no longer open.');
  }

  if (!isResuming && hasStarted(row, span, claimWindow, now)) {
    return fail('This window has already started.');
  }

  return {
    ok: true,
    patches: claimPatches,
    creates: [
      buildSegmentDraft({
        container: row,
        span,
        spanStartsAt: row.startsAt ?? '',
        window: claimWindow,
        memberId: substituteId,
        status: 'UPCOMING',
        requestId: request.id,
        now,
      }),
    ],
    notifications: [decidedNotice(row)],
    touchedDates: [row.date],
  };
};

const approveLeave = (context: PlanningContext): RequestDecision => {
  const { request, rows } = context;
  const row = rows.find((candidate) => candidate.id === request.shiftId);

  if (
    row === undefined ||
    row.memberId !== request.requesterId ||
    row.requestId !== request.id ||
    !isActiveAssignment(row)
  ) {
    return fail('The shift changed since the request was sent.');
  }

  if (
    !context.isResuming &&
    (row.startsAt === null || Date.parse(row.startsAt) <= context.now.getTime())
  ) {
    return fail('This shift has already started.');
  }

  const substituteId =
    request.status === 'PENDING' ? request.substituteMemberId : null;
  const plan = planSplit({
    container: row,
    window: readRequestWindow(request) ?? {
      startTime: row.startTime ?? '',
      endTime: row.endTime ?? '',
    },
    substituteId,
    requestId: request.id,
    openRequestId: request.id,
    dedupeKey: `cover-needed:${request.id}`,
    context,
  });

  return {
    ok: true,
    ...plan,
    patches: [
      ...plan.patches,
      buildReviewPatch({ ...context, request, status: 'APPROVED' }),
    ],
    notifications: [
      planRequestDecidedNotice({
        request,
        shift: row,
        isApproved: true,
        note: context.reviewNote,
        recipients: [
          ...(request.requesterId === null ? [] : [request.requesterId]),
          ...(substituteId === null ? [] : [substituteId]),
        ],
        actorMemberId: context.actorMemberId,
      }),
      ...plan.notifications,
    ],
  };
};

const finishAppliedApproval = (context: ApprovalContext): RequestDecision => {
  const { request, parentLeave, rows } = context;
  const held = rows.find(
    (row) => row.requestId === request.id && row.status !== 'CANCELLED',
  );
  const shift =
    rows.find((row) => row.id === request.shiftId) ?? held ?? rows[0];

  if (shift === undefined) {
    return fail('The shift changed since the request was sent.');
  }

  const rootId = getRootShiftId(shift);
  const openRequestId =
    request.requestType === 'LEAVE' ? request.id : (parentLeave?.id ?? null);
  const openPieces = rows.filter(
    (row) =>
      getRootShiftId(row) === rootId &&
      row.memberId === null &&
      row.requestId === openRequestId &&
      OPEN_STATUSES.includes(row.status),
  );
  const substituteId =
    request.requestType === 'LEAVE'
      ? request.substituteMemberId
      : request.requesterId;
  const window = readRequestWindow(request);
  const isParentStillOpen =
    request.requestType === 'CLAIM' && parentLeave?.status === 'OPEN_FOR_COVER';

  return {
    ok: true,
    patches: [
      buildReviewPatch({ ...context, request, status: 'APPROVED' }),
      ...(isParentStillOpen && parentLeave !== null
        ? [
            buildReviewPatch({
              ...context,
              request: parentLeave,
              status: 'APPROVED',
            }),
          ]
        : []),
    ],
    creates: [],
    notifications: [
      planRequestDecidedNotice({
        request,
        shift,
        isApproved: true,
        note: context.reviewNote,
        recipients: [
          ...new Set(
            [request.requesterId, substituteId].flatMap((memberId) =>
              memberId === null ? [] : [memberId],
            ),
          ),
        ],
        actorMemberId: context.actorMemberId,
      }),
      ...(request.requestType === 'CLAIM' &&
      parentLeave !== null &&
      substituteId !== null &&
      window !== null
        ? [
            planLeaveCoveredNotice({
              leave: parentLeave,
              shift,
              substituteName: context.memberNames.get(substituteId) ?? null,
              window,
              claimId: request.id,
              actorMemberId: context.actorMemberId,
            }),
          ]
        : []),
      ...planCoverNeededNotices({
        shift,
        linkShiftId: rootId,
        pieces: openPieces.map((piece) =>
          buildWholeRowPiece(piece, context.settings.takeoverMinHours),
        ),
        dedupeKey: `cover-needed:${request.id}`,
        actorMemberId: context.actorMemberId,
      }),
    ],
    touchedDates: [shift.date],
  };
};

// SWAP exchanges the holders and keeps each row's source, so a fixed slot
// stays counted as fixed by the week planner.
const approveSwap = (context: ApprovalContext): RequestDecision => {
  const { request, rows, now } = context;
  const ownRow = rows.find((row) => row.id === request.shiftId);
  const otherRow = rows.find((row) => row.id === request.swapShiftId);
  const otherMemberId = request.substituteMemberId;
  const isUpcoming = (row: ShiftRow | undefined): row is ShiftRow =>
    row !== undefined &&
    row.status === 'UPCOMING' &&
    row.startsAt !== null &&
    Date.parse(row.startsAt) > now.getTime();

  const requesterId = request.requesterId;

  if (
    ownRow === undefined ||
    otherRow === undefined ||
    otherMemberId === null ||
    requesterId === null
  ) {
    return fail('The shifts changed since the request was sent.');
  }

  // A retry after a failed run finds one or both holders already exchanged.
  // Then the swap was decided before any start, so a side still to write may
  // have started, but not been worked: its punches would move to the other.
  const isOwnSwapped =
    isActiveAssignment(ownRow) && ownRow.memberId === otherMemberId;
  const isOtherSwapped =
    isActiveAssignment(otherRow) && otherRow.memberId === requesterId;
  const isResuming = isOwnSwapped || isOtherSwapped;
  const canWrite = (row: ShiftRow, holderId: string): boolean =>
    row.memberId === holderId &&
    (isResuming
      ? isActiveAssignment(row) && row.checkInAt === null
      : isUpcoming(row));

  if (
    (!isOwnSwapped && !canWrite(ownRow, requesterId)) ||
    (!isOtherSwapped && !canWrite(otherRow, otherMemberId))
  ) {
    return fail('The shifts changed since the request was sent.');
  }

  if (
    !isResuming &&
    (hasSwapBlockingHistory(ownRow) || hasSwapBlockingHistory(otherRow))
  ) {
    return fail(
      'A shift that needs cover, was shortened or was cancelled late cannot be swapped.',
    );
  }

  return {
    ok: true,
    patches: [
      ...(isOwnSwapped
        ? []
        : [
            {
              entity: 'shift' as const,
              id: ownRow.id,
              data: { memberId: otherMemberId },
              summary: `Swapped ${ownRow.templateCode ?? ownRow.name} ${ownRow.date} to another member`,
              oldValue: { memberId: ownRow.memberId },
            },
          ]),
      ...(isOtherSwapped
        ? []
        : [
            {
              entity: 'shift' as const,
              id: otherRow.id,
              data: { memberId: requesterId },
              summary: `Swapped ${otherRow.templateCode ?? otherRow.name} ${otherRow.date} to another member`,
              oldValue: { memberId: otherRow.memberId },
            },
          ]),
      buildReviewPatch({ ...context, request, status: 'APPROVED' }),
    ],
    creates: [],
    notifications: [
      planRequestDecidedNotice({
        request,
        shift: ownRow,
        isApproved: true,
        note: context.reviewNote,
        recipients: [requesterId, otherMemberId],
        actorMemberId: context.actorMemberId,
      }),
    ],
    touchedDates: [ownRow.date, otherRow.date],
  };
};

const approveAttendanceFix = (context: ApprovalContext): RequestDecision => {
  const { request, rows, attendance, now } = context;
  const row = rows.find((candidate) => candidate.id === request.shiftId);

  if (row === undefined || row.memberId !== request.requesterId) {
    return fail('The shift changed since the request was sent.');
  }

  const editable = checkAttendanceEditable(row);

  if (!editable.ok) {
    return fail(editable.error);
  }

  const checkInAt =
    attendance?.checkInAt !== undefined
      ? attendance.checkInAt
      : (request.proposedCheckInAt ?? row.checkInAt);
  const checkOutAt =
    attendance?.checkOutAt !== undefined
      ? attendance.checkOutAt
      : (request.proposedCheckOutAt ?? row.checkOutAt);
  const punches = validateAttendancePunches({ checkInAt, checkOutAt, now });

  if (!punches.ok) {
    return fail(punches.error);
  }

  const patch = applyAttendanceEdit({
    shift: { ...row, startsAt: editable.startsAt, endsAt: editable.endsAt },
    checkInAt,
    checkOutAt,
    settings: context.settings,
  });

  return {
    ok: true,
    patches: [
      {
        entity: 'shift',
        id: row.id,
        data: patch,
        summary: `Approved an attendance fix of ${row.templateCode ?? row.name} ${row.date}`,
        oldValue: {
          checkInAt: row.checkInAt,
          checkOutAt: row.checkOutAt,
          status: row.status,
          workingMinutes: row.workingMinutes,
          checkInLateMinutes: row.checkInLateMinutes,
          attendanceSource: row.attendanceSource,
          isManuallyEdited: row.isManuallyEdited,
        },
      },
      buildReviewPatch({ ...context, request, status: 'APPROVED' }),
    ],
    creates: [],
    notifications: [
      planRequestDecidedNotice({
        request,
        shift: row,
        isApproved: true,
        note: context.reviewNote,
        recipients: request.requesterId === null ? [] : [request.requesterId],
        actorMemberId: context.actorMemberId,
      }),
    ],
    touchedDates: [row.date],
  };
};

const planFreshApproval = (context: PlanningContext): RequestDecision => {
  switch (context.request.requestType) {
    case 'CLAIM':
      return approveClaim(context);
    case 'LEAVE':
      return approveLeave(context);
    case 'SWAP':
      return approveSwap(context);
    case 'ATTENDANCE_FIX':
      return approveAttendanceFix(context);
    default:
      return fail('This request cannot be approved.');
  }
};

// What approving a request writes, read against the rows as they are now:
// anything that moved since the request was sent refuses rather than
// guesses. The caller refuses a plan whose dates fall in a locked month.
export const planRequestApproval = (
  context: ApprovalContext,
): RequestDecision => {
  const landed = readLandedApproval(context.request, context.rows);
  const decision = planFreshApproval({
    ...context,
    isResuming: landed !== 'NONE',
  });

  return !decision.ok && landed === 'COMPLETE'
    ? finishAppliedApproval(context)
    : decision;
};
