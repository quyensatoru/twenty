import { type RequestPatch, type RequestPlan } from '../types/request-plan';
import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import {
  planCoverNeededNotices,
  planLeaveCancelledNotices,
  planRequestDecidedNotice,
  planSubstituteDeclinedNotice,
  type ShiftForNotice,
} from './build-request-notification.util';
import {
  buildReviewPatch,
  type RequestDecision,
} from './plan-request-approval.util';
import { buildWholeRowPiece, getRootShiftId } from './plan-takeover-split.util';
import { readLandedApproval } from './read-landed-approval.util';
import {
  isWindowInside,
  readSegmentWindow,
  readWindowInSegment,
} from './segment-window.util';

const LIVE_CLAIM_STATUSES = ['PENDING', 'APPROVED'];
const LIVE_REQUEST_STATUSES = ['PENDING', 'OPEN_FOR_COVER', 'APPROVED'];

// Every row cut from `original`'s hours, however it was split since: pieces
// share the root, and a leave filed on a piece only covers that piece's hours.
const isPieceOf = (row: ShiftRow, original: ShiftRow): boolean => {
  if (
    row.id === original.id ||
    getRootShiftId(row) !== getRootShiftId(original) ||
    original.startTime === null ||
    original.endTime === null ||
    row.startTime === null ||
    row.endTime === null
  ) {
    return false;
  }

  const span = readSegmentWindow({
    startTime: original.startTime,
    endTime: original.endTime,
  });
  const window = readWindowInSegment(span, {
    startTime: row.startTime,
    endTime: row.endTime,
  });

  return window !== null && isWindowInside(window, span);
};

const releaseLeaveRow = (
  leave: Pick<ShiftRequestRow, 'id'>,
  row: ShiftRow | undefined,
): RequestPatch[] =>
  row !== undefined && row.requestId === leave.id && row.needsCover
    ? [
        {
          entity: 'shift',
          id: row.id,
          data: { needsCover: false },
          summary: `Leave on ${row.templateCode ?? row.name} ${row.date} closed`,
          oldValue: { needsCover: true },
        },
      ]
    : [];

// A manager says no. A rejected leave hands the row back to its holder and
// takes its pending claims down with it.
export const planRequestRejection = ({
  request,
  shift,
  rows,
  childClaims,
  actorMemberId,
  reviewNote,
  now,
}: {
  request: ShiftRequestRow;
  shift: ShiftForNotice;
  rows: ShiftRow[];
  childClaims: ShiftRequestRow[];
  actorMemberId: string | null;
  reviewNote: string | null;
  now: Date;
}): RequestPlan => {
  const review = { actorMemberId, reviewNote, now };
  const pendingClaims =
    request.requestType === 'LEAVE'
      ? childClaims.filter((claim) => claim.status === 'PENDING')
      : [];
  const decided = (target: ShiftRequestRow, recipients: string[]) =>
    planRequestDecidedNotice({
      request: target,
      shift,
      isApproved: false,
      note: reviewNote,
      recipients,
      actorMemberId,
    });

  return {
    patches: [
      buildReviewPatch({ ...review, request, status: 'REJECTED' }),
      ...(request.requestType === 'LEAVE'
        ? releaseLeaveRow(
            request,
            rows.find((row) => row.id === request.shiftId),
          )
        : []),
      ...pendingClaims.map((claim) =>
        buildReviewPatch({ ...review, request: claim, status: 'REJECTED' }),
      ),
    ],
    creates: [],
    notifications: [
      decided(request, [
        ...(request.requesterId === null ? [] : [request.requesterId]),
        ...(request.requestType === 'LEAVE' &&
        request.status === 'PENDING' &&
        request.substituteMemberId !== null
          ? [request.substituteMemberId]
          : []),
      ]),
      ...pendingClaims.map((claim) =>
        decided(claim, claim.requesterId === null ? [] : [claim.requesterId]),
      ),
    ],
    touchedDates: request.requestType === 'LEAVE' ? [shift.date] : [],
  };
};

// The requester takes a request back. A leave can be taken back even after
// someone covered it, until the shift starts (edge 14): the requester gets
// the row back, every piece made from the leave is cancelled, and whoever
// had taken over hears about it through the leave, never through the
// cancel-shift notice (spec 6.3).
export const planRequestCancel = ({
  request,
  rows,
  childClaims,
  pieceRequests = [],
  requesterName,
  now,
}: {
  request: ShiftRequestRow;
  rows: ShiftRow[];
  childClaims: ShiftRequestRow[];
  // Requests about the pieces (a substitute's own leave, its claims): they
  // lose their hours with the pieces.
  pieceRequests?: ShiftRequestRow[];
  requesterName: string | null;
  now: Date;
}): RequestDecision => {
  const cancellable =
    request.requestType === 'LEAVE'
      ? ['PENDING', 'OPEN_FOR_COVER', 'APPROVED']
      : ['PENDING'];

  if (!cancellable.includes(request.status)) {
    return {
      ok: false,
      error: { message: 'This request can no longer be cancelled.' },
    };
  }

  const cancelRequest = (target: ShiftRequestRow): RequestPatch => ({
    entity: 'shiftRequest',
    id: target.id,
    data: { status: 'CANCELLED' },
    summary: `${target.requestType ?? 'Request'} ${target.status} -> CANCELLED`,
    oldValue: { status: target.status },
  });

  if (request.requestType !== 'LEAVE') {
    // Its approval is already landing: the manager finishes it, as a reject
    // is refused too.
    if (readLandedApproval(request, rows) !== 'NONE') {
      return {
        ok: false,
        error: {
          message:
            'This request was partly carried out. Ask a manager to approve it to finish.',
        },
      };
    }

    return {
      ok: true,
      patches: [cancelRequest(request)],
      creates: [],
      notifications: [],
      touchedDates: [],
    };
  }

  const original = rows.find((row) => row.id === request.shiftId);

  if (original === undefined) {
    return { ok: false, error: { message: 'Shift not found.' } };
  }

  if (
    original.startsAt === null ||
    Date.parse(original.startsAt) <= now.getTime()
  ) {
    return { ok: false, error: { message: 'This shift has already started.' } };
  }

  const liveClaims = childClaims.filter((claim) =>
    LIVE_CLAIM_STATUSES.includes(claim.status),
  );
  // A row the requester dropped outside the request flow (a registration
  // cancel) stays dropped, with its late-cancel history.
  const isSplitByLeave =
    original.status === 'CANCELLED' && original.cancelledViaRequest;
  // Unsplit, only pieces an approval of this leave or its claims wrote before
  // its run failed are left to take back.
  const handledIds = new Set([request.id, ...liveClaims.map(({ id }) => id)]);
  const allPieces = rows.filter(
    (row) =>
      isPieceOf(row, original) &&
      (isSplitByLeave ||
        (row.requestId !== null && handledIds.has(row.requestId))),
  );
  const pieces = allPieces.filter((piece) => piece.status !== 'CANCELLED');
  const pieceIds = new Set(allPieces.map((piece) => piece.id));
  const nestedLeaveIds = new Set(
    pieceRequests
      .filter(
        (pieceRequest) =>
          pieceRequest.requestType === 'LEAVE' &&
          pieceRequest.shiftId !== null &&
          pieceIds.has(pieceRequest.shiftId),
      )
      .map((pieceRequest) => pieceRequest.id),
  );
  const nestedRequests = pieceRequests.filter(
    (pieceRequest) =>
      !handledIds.has(pieceRequest.id) &&
      LIVE_REQUEST_STATUSES.includes(pieceRequest.status) &&
      ((pieceRequest.shiftId !== null && pieceIds.has(pieceRequest.shiftId)) ||
        nestedLeaveIds.has(pieceRequest.id) ||
        (pieceRequest.parentRequestId !== null &&
          nestedLeaveIds.has(pieceRequest.parentRequestId))),
  );
  const restore: RequestPatch[] = !isSplitByLeave
    ? releaseLeaveRow(request, original)
    : [
        {
          entity: 'shift',
          id: original.id,
          data: {
            memberId: request.requesterId,
            status: 'UPCOMING',
            cancelledViaRequest: false,
            needsCover: false,
          },
          summary: `Gave ${original.templateCode ?? original.name} ${original.date} back after the leave was cancelled`,
          oldValue: {
            memberId: original.memberId,
            status: original.status,
            cancelledViaRequest: original.cancelledViaRequest,
            needsCover: original.needsCover,
          },
        },
      ];
  const substituteIds = [
    ...new Set([
      ...[...liveClaims, ...nestedRequests].flatMap((claim) =>
        claim.requesterId === null ? [] : [claim.requesterId],
      ),
      ...pieces.flatMap((piece) =>
        piece.memberId === null ? [] : [piece.memberId],
      ),
      ...(request.substituteMemberId === null
        ? []
        : [request.substituteMemberId]),
    ]),
  ].filter((memberId) => memberId !== request.requesterId);

  return {
    ok: true,
    patches: [
      ...restore,
      ...pieces.map((piece): RequestPatch => ({
        entity: 'shift',
        id: piece.id,
        data: {
          status: 'CANCELLED',
          cancelledViaRequest: true,
          needsCover: false,
        },
        summary: `Cancelled ${piece.templateCode ?? piece.name} ${piece.date} ${piece.startTime}-${piece.endTime}: its leave was cancelled`,
        oldValue: {
          status: piece.status,
          memberId: piece.memberId,
          needsCover: piece.needsCover,
        },
      })),
      ...liveClaims.map(cancelRequest),
      ...nestedRequests.map(cancelRequest),
      cancelRequest(request),
    ],
    creates: [],
    notifications: planLeaveCancelledNotices({
      leave: request,
      shift: original,
      requesterName,
      substituteIds,
    }),
    touchedDates: [original.date],
  };
};

// Edge 13: the asked substitute says no, so the leave opens to the team.
export const planSubstituteDecline = ({
  leave,
  shift,
  substituteName,
  takeoverMinHours,
}: {
  leave: ShiftRequestRow;
  shift: ShiftForNotice;
  substituteName: string | null;
  takeoverMinHours: number;
}): RequestPlan => {
  const substituteId = leave.substituteMemberId ?? '';

  return {
    patches: [
      {
        entity: 'shiftRequest',
        id: leave.id,
        data: {
          status: 'OPEN_FOR_COVER',
          coverMode: 'OPEN_TEAM',
          substituteMemberId: null,
          segmentStartTime: null,
          segmentEndTime: null,
          warnings: [],
        },
        summary: 'Substitute declined; leave opened to the team',
        oldValue: {
          status: leave.status,
          coverMode: leave.coverMode,
          substituteMemberId: leave.substituteMemberId,
          segmentStartTime: leave.segmentStartTime,
          segmentEndTime: leave.segmentEndTime,
        },
      },
    ],
    creates: [],
    notifications: [
      planSubstituteDeclinedNotice({
        leave,
        shift,
        substituteName,
        substituteId,
      }),
      ...planCoverNeededNotices({
        shift,
        linkShiftId: shift.id,
        pieces: [buildWholeRowPiece(shift, takeoverMinHours)],
        dedupeKey: `cover-needed:${leave.id}:declined:${substituteId}`,
        actorMemberId: substituteId,
      }),
    ],
    touchedDates: [],
  };
};
