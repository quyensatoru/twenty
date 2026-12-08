import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import { type RequestMessage } from '../types/request-message';
import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { formatDayMonth } from './format-day-month.util';
import {
  isActiveAssignment,
  isTemplateAllowedFor,
} from './registration-rows.util';
import {
  doWindowsOverlap,
  formatWindow,
  getWindowInstants,
  getWindowMinutes,
  isWindowInside,
  readSegmentWindow,
  readWindowInSegment,
  type TimeWindow,
} from './segment-window.util';
import { getWeekdayIndex } from './shift-calendar.util';
import { getWeekStart } from './shift-week-window.util';

// The open part of a shift a claim is made on: one contiguous window.
export type ClaimSegment = {
  shiftId: string;
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  // Who gave the hours up; they cannot claim them back here.
  holderId: string | null;
  // UNFILLED, or too close to its start for the team to pick it up.
  isManagerOnly: boolean;
  // The template's AC-6 list; empty means everyone.
  allowedMemberIds: string[] | null;
};

export type ClaimantRow = Pick<
  ShiftRow,
  | 'id'
  | 'date'
  | 'status'
  | 'memberId'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'endsAt'
>;

export type ResolvedClaimWindow = TimeWindow & {
  startsAt: string;
  endsAt: string;
};

export type ClaimValidation =
  | { ok: true; warnings: RequestMessage[]; window: ResolvedClaimWindow }
  | { ok: false; error: RequestMessage; warnings: RequestMessage[] };

const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_HOUR = 3_600_000;

const fail = (error: RequestMessage): ClaimValidation => ({
  ok: false,
  error,
  warnings: [],
});

const roundHours = (milliseconds: number): number =>
  Math.round((milliseconds / MILLISECONDS_PER_HOUR) * 100) / 100;

// The rules of spec 6 for one claim. Errors refuse it (AC-17, edge 15);
// warnings let it through but keep it out of auto-approval (AC-18).
// `otherClaims` are the windows already claimed or taken on this segment.
export const validateClaim = ({
  segment,
  window,
  claimant,
  claimantRows,
  otherClaims,
  settings,
  now,
}: {
  segment: ClaimSegment;
  window: { startTime: unknown; endTime: unknown };
  claimant: { memberId: string; isManager: boolean };
  claimantRows: ClaimantRow[];
  otherClaims: TimeWindow[];
  settings: Pick<ShiftSettings, 'takeoverMinHours' | 'weekendShiftsMax'>;
  now: Date;
}): ClaimValidation => {
  const segmentWindow = readSegmentWindow(segment);
  const claimWindow = readWindowInSegment(segmentWindow, window);

  if (claimWindow === null) {
    return fail({ message: 'Pick a start and an end time.' });
  }

  if (!isWindowInside(claimWindow, segmentWindow)) {
    return fail({
      message: 'The window must be inside the open part of the shift.',
    });
  }

  if (segment.holderId === claimant.memberId) {
    return fail({ message: 'You cannot take over your own shift.' });
  }

  const claimMinutes = getWindowMinutes(claimWindow);
  const isWholeSegment =
    claimWindow.start === segmentWindow.start &&
    claimWindow.end === segmentWindow.end;
  const isWholeHours =
    (claimWindow.start - segmentWindow.start) % MINUTES_PER_HOUR === 0 &&
    claimMinutes % MINUTES_PER_HOUR === 0;

  if (!isWholeHours && !(claimant.isManager && isWholeSegment)) {
    return fail({ message: 'Pick whole hours.' });
  }

  if (segment.isManagerOnly && !claimant.isManager) {
    return fail({ message: 'Only a manager can assign this piece.' });
  }

  if (
    !claimant.isManager &&
    !isTemplateAllowedFor(segment, claimant.memberId)
  ) {
    return fail({ message: 'This shift is limited to its allowed members.' });
  }

  if (
    !claimant.isManager &&
    claimMinutes < settings.takeoverMinHours * MINUTES_PER_HOUR
  ) {
    return fail({
      message: 'Take at least {hours}h.',
      values: { hours: settings.takeoverMinHours },
    });
  }

  const instants = getWindowInstants({
    segment: segmentWindow,
    segmentStartsAt: segment.startsAt,
    window: claimWindow,
  });

  if (Date.parse(instants.startsAt) <= now.getTime()) {
    return fail({ message: 'This window has already started.' });
  }

  const takenWindows = otherClaims.flatMap((other) => {
    const takenWindow = readWindowInSegment(segmentWindow, other);

    return takenWindow === null ? [] : [takenWindow];
  });

  if (takenWindows.some((taken) => doWindowsOverlap(claimWindow, taken))) {
    return fail({ message: 'This window was just claimed.' });
  }

  const warnings: RequestMessage[] = [];
  const claimStart = Date.parse(instants.startsAt);
  const claimEnd = Date.parse(instants.endsAt);
  const ownRows = claimantRows
    .flatMap((row) =>
      row.memberId === claimant.memberId &&
      row.id !== segment.shiftId &&
      isActiveAssignment(row) &&
      row.startsAt !== null &&
      row.endsAt !== null
        ? [
            {
              row,
              start: Date.parse(row.startsAt),
              end: Date.parse(row.endsAt),
            },
          ]
        : [],
    )
    .sort((left, right) => left.start - right.start);

  for (const { row, start, end } of ownRows) {
    if (start < claimEnd && claimStart < end) {
      warnings.push({
        message: 'Overlaps your shift on {date} {startTime}–{endTime}.',
        values: {
          date: formatDayMonth(row.date),
          startTime: row.startTime ?? '',
          endTime: row.endTime ?? '',
        },
      });
    }
  }

  // Grow the duty block from the claim through every own row it touches.
  let blockStart = claimStart;
  let blockEnd = claimEnd;
  let hasGrown = true;

  while (hasGrown) {
    hasGrown = false;

    for (const { start, end } of ownRows) {
      if (start <= blockEnd && end >= blockStart) {
        if (start < blockStart || end > blockEnd) {
          blockStart = Math.min(blockStart, start);
          blockEnd = Math.max(blockEnd, end);
          hasGrown = true;
        }
      }
    }
  }

  if (blockEnd - blockStart > claimEnd - claimStart) {
    warnings.push({
      message: 'On duty {hours}h in a row',
      values: { hours: roundHours(blockEnd - blockStart) },
    });
  }

  const weekendIndexes = WEEK_DAY_INDEXES_BY_DAY_KIND.WEEKEND;

  if (weekendIndexes.includes(getWeekdayIndex(segment.date))) {
    const weekStart = getWeekStart(segment.date);
    const weekendShiftCount = ownRows.filter(
      ({ row }) =>
        getWeekStart(row.date) === weekStart &&
        weekendIndexes.includes(getWeekdayIndex(row.date)),
    ).length;

    if (weekendShiftCount + 1 > settings.weekendShiftsMax) {
      warnings.push({
        message: 'More than {maximum} weekend shifts this week.',
        values: { maximum: settings.weekendShiftsMax },
      });
    }
  }

  return {
    ok: true,
    warnings,
    window: { ...formatWindow(claimWindow), ...instants },
  };
};

type SavedClaim = Pick<
  ShiftRequestRow,
  'id' | 'createdAt' | 'segmentStartTime' | 'segmentEndTime'
>;

const isSavedBefore = (left: SavedClaim, right: SavedClaim): boolean => {
  const leftAt = Date.parse(left.createdAt);
  const rightAt = Date.parse(right.createdAt);

  return leftAt === rightAt ? left.id < right.id : leftAt < rightAt;
};

// Edge 15 after the write: of two overlapping claims saved at once, the one
// saved first wins, so both writers reach the same verdict whatever order
// their reads ran in.
export const isClaimBeatenByEarlierClaim = ({
  claim,
  others,
  segment,
}: {
  claim: SavedClaim;
  others: SavedClaim[];
  segment: TimeWindow;
}): boolean => {
  const span = readSegmentWindow(segment);
  const readClaimWindow = (saved: SavedClaim) =>
    saved.segmentStartTime === null || saved.segmentEndTime === null
      ? null
      : readWindowInSegment(span, {
          startTime: saved.segmentStartTime,
          endTime: saved.segmentEndTime,
        });
  const ownWindow = readClaimWindow(claim);

  return (
    ownWindow !== null &&
    others.some((other) => {
      const otherWindow = readClaimWindow(other);

      return (
        other.id !== claim.id &&
        otherWindow !== null &&
        doWindowsOverlap(ownWindow, otherWindow) &&
        isSavedBefore(other, claim)
      );
    })
  );
};
