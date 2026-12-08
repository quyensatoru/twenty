import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { getRootShiftId, type OpenPiece } from './plan-takeover-split.util';
import { isActiveAssignment } from './registration-rows.util';
import {
  formatWindow,
  getWindowInstants,
  getWindowMinutes,
  type MinuteWindow,
  readSegmentWindow,
  readWindowInSegment,
  subtractWindows,
  type TimeWindow,
} from './segment-window.util';

// LEAVE: a requester's row while their leave is open to the team.
// OPEN: a piece nobody holds (left by a split, or UNFILLED).
// FREED: hours a member gave back through registration (cancel or shrink).
export type OpenSegmentKind = 'LEAVE' | 'OPEN' | 'FREED';

export type TakenPiece = TimeWindow & {
  memberId: string | null;
  isPending: boolean;
  requestId: string | null;
};

export type OpenSegment = {
  shiftId: string;
  rootShiftId: string;
  kind: OpenSegmentKind;
  leaveRequestId: string | null;
  date: string;
  shiftTemplateId: string | null;
  templateCode: string | null;
  templateName: string | null;
  // The claimable span; a FREED tail starts where the kept hours end.
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  holderId: string | null;
  isManagerOnly: boolean;
  allowedMemberIds: string[];
  freePieces: OpenPiece[];
  takenPieces: TakenPiece[];
};

// The columns the freed-hours helpers read, so schedule rows can use them too.
export type SegmentRow = Pick<
  ShiftRow,
  | 'id'
  | 'date'
  | 'status'
  | 'memberId'
  | 'shiftTemplateId'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'endsAt'
  | 'originShiftId'
  | 'savedAt'
  | 'cancelledAt'
  | 'cancelledViaRequest'
  | 'previousStartTime'
  | 'previousEndTime'
>;

const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_HOUR = 3_600_000;
const OPEN_STATUSES = ['OPEN', 'UNFILLED'];

const hasWindow = <TRow extends SegmentRow>(
  row: TRow,
): row is TRow & {
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
} =>
  row.startTime !== null &&
  row.endTime !== null &&
  row.startsAt !== null &&
  row.endsAt !== null;

// A later registration of the same slot (by anyone) took the cancelled hours
// back, so they are no longer free.
const isReRegistered = (row: SegmentRow, rows: SegmentRow[]): boolean => {
  const { cancelledAt } = row;

  return (
    cancelledAt !== null &&
    rows.some(
      (other) =>
        other.id !== row.id &&
        other.shiftTemplateId === row.shiftTemplateId &&
        other.date === row.date &&
        other.originShiftId === null &&
        isActiveAssignment(other) &&
        other.savedAt !== null &&
        Date.parse(other.savedAt) > Date.parse(cancelledAt),
    )
  );
};

// The hours a registration cancel or shrink gave back, in the row's own
// minutes. Hours handed over through a request are the request's business,
// except a shrink tail that predates it.
export const readFreedWindow = (
  row: SegmentRow,
  rows: SegmentRow[],
): MinuteWindow | null => {
  if (row.memberId === null || !hasWindow(row)) {
    return null;
  }

  const ownWindow = readSegmentWindow(row);
  const savedWindow =
    row.previousEndTime === null
      ? ownWindow
      : readSegmentWindow({
          startTime: row.previousStartTime ?? row.startTime,
          endTime: row.previousEndTime,
        });

  if (row.status === 'CANCELLED' && !row.cancelledViaRequest) {
    return isReRegistered(row, rows) ? null : savedWindow;
  }

  const holdsOwnWindow =
    isActiveAssignment(row) ||
    (row.status === 'CANCELLED' && row.cancelledViaRequest);

  return holdsOwnWindow && savedWindow.end > ownWindow.end
    ? { start: ownWindow.end, end: savedWindow.end }
    : null;
};

const MILLISECONDS_PER_MINUTE = 60_000;

// Rows already holding hours of `span`: every live piece of the same original
// row (a piece taken from a dropped piece points at the root, not at it),
// clipped to the span by instant so pieces either side of midnight line up.
const readTakenRowWindows = <TRow extends SegmentRow>({
  row,
  rows,
  span,
  spanStartsAt,
}: {
  row: TRow;
  rows: TRow[];
  span: MinuteWindow;
  spanStartsAt: string;
}): { window: MinuteWindow; piece: TRow }[] => {
  const rootShiftId = getRootShiftId(row);
  const offset = (instant: string) =>
    span.start +
    (Date.parse(instant) - Date.parse(spanStartsAt)) / MILLISECONDS_PER_MINUTE;

  return rows.flatMap((piece) => {
    if (
      piece.id === row.id ||
      piece.status === 'CANCELLED' ||
      getRootShiftId(piece) !== rootShiftId ||
      piece.startsAt === null ||
      piece.endsAt === null
    ) {
      return [];
    }

    const window = {
      start: Math.max(span.start, offset(piece.startsAt)),
      end: Math.min(span.end, offset(piece.endsAt)),
    };

    return window.end > window.start ? [{ window, piece }] : [];
  });
};

// A FREED window with the rows already holding part of it, measured on the
// freed window itself (a shrink tail lies outside the row's own window).
export const readFreedSpan = <TRow extends SegmentRow>(
  row: TRow,
  rows: TRow[],
): {
  window: MinuteWindow;
  startsAt: string;
  taken: { window: MinuteWindow; piece: TRow }[];
} | null => {
  const freed = readFreedWindow(row, rows);

  if (freed === null || !hasWindow(row)) {
    return null;
  }

  const { startsAt } = getWindowInstants({
    segment: readSegmentWindow(row),
    segmentStartsAt: row.startsAt,
    window: freed,
  });

  return {
    window: freed,
    startsAt,
    taken: readTakenRowWindows({
      row,
      rows,
      span: freed,
      spanStartsAt: startsAt,
    }),
  };
};

const readTakenWindow = (
  span: MinuteWindow,
  window: { startTime: string | null; endTime: string | null },
): MinuteWindow | null =>
  window.startTime === null || window.endTime === null
    ? null
    : readWindowInSegment(span, window);

// "Ca team đang cần người thay": every segment that still has hours to
// claim, with what is free and what is already claimed or taken. `claims` are
// the PENDING claims; `leaves` the LEAVE requests the rows point at.
export const buildOpenSegments = ({
  rows,
  leaves,
  claims,
  templates,
  settings,
  now,
}: {
  rows: ShiftRow[];
  leaves: ShiftRequestRow[];
  claims: ShiftRequestRow[];
  templates: Pick<ShiftTemplateRow, 'id' | 'allowedMemberIds'>[];
  settings: Pick<ShiftSettings, 'takeoverMinHours' | 'uncoveredDeadlineHours'>;
  now: Date;
}): OpenSegment[] => {
  const leavesById = new Map(
    leaves
      .filter((leave) => leave.requestType === 'LEAVE')
      .map((leave) => [leave.id, leave]),
  );
  const allowedMemberIdsByTemplateId = new Map(
    templates.map((template) => [template.id, template.allowedMemberIds ?? []]),
  );
  const segments: OpenSegment[] = [];

  for (const row of rows) {
    if (!hasWindow(row)) {
      continue;
    }

    const ownWindow = readSegmentWindow(row);
    const linkedLeave =
      row.requestId === null ? undefined : leavesById.get(row.requestId);
    let kind: OpenSegmentKind;
    let span: MinuteWindow;
    let leave: ShiftRequestRow | null = null;
    let freedTaken: { window: MinuteWindow; piece: ShiftRow }[] = [];

    if (
      row.needsCover &&
      isActiveAssignment(row) &&
      linkedLeave?.status === 'OPEN_FOR_COVER'
    ) {
      kind = 'LEAVE';
      span = ownWindow;
      leave = linkedLeave;
    } else if (row.memberId === null && OPEN_STATUSES.includes(row.status)) {
      kind = 'OPEN';
      span = ownWindow;
      leave =
        linkedLeave !== undefined &&
        ['OPEN_FOR_COVER', 'APPROVED'].includes(linkedLeave.status)
          ? linkedLeave
          : null;
    } else {
      const freed = readFreedSpan(row, rows);

      if (freed === null) {
        continue;
      }

      kind = 'FREED';
      span = freed.window;
      freedTaken = freed.taken;
    }

    const instants = getWindowInstants({
      segment: ownWindow,
      segmentStartsAt: row.startsAt,
      window: span,
    });

    if (Date.parse(instants.startsAt) <= now.getTime()) {
      continue;
    }

    const segmentClaims = claims.filter((claim) =>
      leave === null
        ? claim.shiftId === row.id
        : claim.parentRequestId === leave.id,
    );
    const taken: { window: MinuteWindow; piece: TakenPiece }[] = [];

    for (const claim of segmentClaims) {
      const window = readTakenWindow(span, {
        startTime: claim.segmentStartTime,
        endTime: claim.segmentEndTime,
      });

      if (window !== null) {
        taken.push({
          window,
          piece: {
            ...formatWindow(window),
            memberId: claim.requesterId,
            isPending: true,
            requestId: claim.id,
          },
        });
      }
    }

    if (kind === 'FREED') {
      for (const { window, piece } of freedTaken) {
        taken.push({
          window,
          piece: {
            ...formatWindow(window),
            memberId: piece.memberId,
            isPending: false,
            requestId: piece.requestId,
          },
        });
      }
    }

    const isManagerOnly =
      row.status === 'UNFILLED' ||
      Date.parse(instants.startsAt) - now.getTime() <
        settings.uncoveredDeadlineHours * MILLISECONDS_PER_HOUR;
    const freePieces = subtractWindows(
      span,
      taken.map(({ window }) => window),
    ).map((piece) => ({
      ...formatWindow(piece),
      minutes: getWindowMinutes(piece),
      isManagerOnly:
        isManagerOnly ||
        getWindowMinutes(piece) < settings.takeoverMinHours * MINUTES_PER_HOUR,
    }));

    if (freePieces.length === 0) {
      continue;
    }

    segments.push({
      shiftId: row.id,
      rootShiftId: getRootShiftId(row),
      kind,
      leaveRequestId: leave?.id ?? null,
      date: row.date,
      shiftTemplateId: row.shiftTemplateId,
      templateCode: row.templateCode,
      templateName: row.templateName,
      ...formatWindow(span),
      ...instants,
      holderId: kind === 'OPEN' ? (leave?.requesterId ?? null) : row.memberId,
      isManagerOnly,
      allowedMemberIds:
        row.shiftTemplateId === null
          ? []
          : (allowedMemberIdsByTemplateId.get(row.shiftTemplateId) ?? []),
      freePieces,
      takenPieces: taken
        .sort((left, right) => left.window.start - right.window.start)
        .map(({ piece }) => piece),
    });
  }

  return segments.sort(
    (left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt),
  );
};
