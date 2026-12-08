import {
  type MyShiftCard,
  type MyShiftHistoryItem,
  type MyShiftPhase,
  type MyShiftUpcomingItem,
  type MyShiftWeek,
} from '../types/my-shift-overview';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { isActiveAssignment, readRowMinutes } from './registration-rows.util';
import { addDaysToIsoDate } from './shift-calendar.util';
import { getTodayIct } from './shift-time.util';
import { readCheckInWindow } from './validate-attendance-action.util';

const MILLISECONDS_PER_MINUTE = 60_000;
const MILLISECONDS_PER_SECOND = 1000;
const LAST_DAY_OFFSET = 6;
const HISTORY_STATUSES = ['COMPLETED', 'AUTO_CLOSED', 'ABSENT'];

type PhaseShift = Pick<
  ShiftRow,
  'status' | 'checkInAt' | 'checkOutAt' | 'autoClosedAt'
> & {
  startsAt: string;
  endsAt: string;
};

type ScheduledShift = ShiftRow & { startsAt: string; endsAt: string };

type WindowSettings = Pick<ShiftSettings, 'checkInOpensBeforeMinutes'>;

type CardSettings = Pick<
  ShiftSettings,
  | 'checkInOpensBeforeMinutes'
  | 'earlyCheckOutToleranceMinutes'
  | 'autoCloseAfterMinutes'
>;

const isScheduled = (row: ShiftRow): row is ScheduledShift =>
  row.startsAt !== null && row.endsAt !== null;

const shiftInstant = (instant: string, minutes: number): string =>
  new Date(
    Date.parse(instant) + minutes * MILLISECONDS_PER_MINUTE,
  ).toISOString();

const clampPercent = (value: number): number =>
  Math.min(100, Math.max(0, Math.round(value * 10) / 10));

// Null when the row has nothing left to show: closed by the tick, or a check-in
// window that ended without one (the tick marks it absent). The status and
// window checks are validateCheckIn's and validateCheckOut's, in their order.
export const readMyShiftPhase = (
  shift: PhaseShift,
  nowMilliseconds: number,
  settings: WindowSettings,
): MyShiftPhase | null => {
  const startsAt = Date.parse(shift.startsAt);
  const endsAt = Date.parse(shift.endsAt);

  if (shift.status === 'AUTO_CLOSED' && shift.autoClosedAt !== null) {
    return 'AUTO_CLOSED';
  }

  if (shift.checkOutAt !== null) {
    return shift.status === 'COMPLETED' ? 'DONE' : null;
  }

  if (shift.checkInAt !== null) {
    if (shift.status !== 'IN_PROGRESS') {
      return null;
    }

    return nowMilliseconds < endsAt ? 'IN_PROGRESS' : 'CHECK_OUT_DUE';
  }

  if (shift.status !== 'UPCOMING') {
    return null;
  }

  if (nowMilliseconds < startsAt) {
    return 'BEFORE';
  }

  return nowMilliseconds <= readCheckInWindow(shift, settings).closesAt
    ? 'LATE'
    : null;
};

const toCard = (
  row: ScheduledShift,
  phase: MyShiftPhase,
  settings: CardSettings,
): MyShiftCard => ({
  shiftId: row.id,
  date: row.date,
  status: row.status,
  templateName: row.templateName,
  templateCode: row.templateCode,
  startTime: row.startTime,
  endTime: row.endTime,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  scheduledMinutes: readRowMinutes(row),
  phase,
  checkInAt: row.checkInAt,
  checkOutAt: row.checkOutAt,
  checkInLateMinutes: row.checkInLateMinutes,
  workingMinutes: row.workingMinutes,
  handoverNote: row.handoverNote,
  checkInOpensAt: new Date(
    readCheckInWindow(row, settings).opensAt,
  ).toISOString(),
  fullPayCheckOutAt: shiftInstant(
    row.endsAt,
    -settings.earlyCheckOutToleranceMinutes,
  ),
  autoClosesAt: shiftInstant(row.endsAt, settings.autoCloseAfterMinutes),
  autoClosedAt: row.autoClosedAt,
});

const FINISHED_PHASES: MyShiftPhase[] = ['DONE', 'AUTO_CLOSED'];

const readFinishedAt = (row: ShiftRow): string | null =>
  row.checkOutAt ?? row.autoClosedAt;

// The shift the main card is about: one being worked or waiting for its
// check-in first, then today's last finished one (checked out or closed by
// the tick) until the next check-in opens, then the next one coming.
export const selectMyShift = ({
  rows,
  now,
  settings,
}: {
  rows: ShiftRow[];
  now: Date;
  settings: CardSettings;
}): MyShiftCard | null => {
  const nowMilliseconds = now.getTime();
  const candidates = rows
    .filter((row) => isActiveAssignment(row))
    .filter(isScheduled)
    .flatMap((row) => {
      const phase = readMyShiftPhase(row, nowMilliseconds, settings);

      return phase === null ? [] : [{ row, phase }];
    });
  const earliestIn = (phases: MyShiftPhase[]) =>
    candidates
      .filter((candidate) => phases.includes(candidate.phase))
      .sort(
        (left, right) =>
          Date.parse(left.row.startsAt) - Date.parse(right.row.startsAt) ||
          left.row.id.localeCompare(right.row.id),
      )[0];

  const current =
    earliestIn(['IN_PROGRESS', 'CHECK_OUT_DUE']) ?? earliestIn(['LATE']);

  if (current !== undefined) {
    return toCard(current.row, current.phase, settings);
  }

  const next = earliestIn(['BEFORE']);
  const lastDone = candidates
    .filter((candidate) => FINISHED_PHASES.includes(candidate.phase))
    .sort(
      (left, right) =>
        Date.parse(readFinishedAt(right.row) ?? '') -
        Date.parse(readFinishedAt(left.row) ?? ''),
    )[0];
  const lastFinishedAt =
    lastDone === undefined ? null : readFinishedAt(lastDone.row);
  const nextCard =
    next === undefined ? null : toCard(next.row, next.phase, settings);

  if (
    lastDone !== undefined &&
    lastFinishedAt !== null &&
    getTodayIct(new Date(lastFinishedAt)) === getTodayIct(now) &&
    (nextCard === null || nowMilliseconds < Date.parse(nextCard.checkInOpensAt))
  ) {
    return toCard(lastDone.row, lastDone.phase, settings);
  }

  return nextCard;
};

// The minute tick closes a forgotten check-out within a minute of this.
const AUTO_CLOSE_GRACE_MILLISECONDS = 60_000;

// The loaded card no longer says what the server would: its window ran out
// on screen, or the tick has auto-closed a check-out nobody made.
export const isMyShiftCardStale = (
  card: MyShiftCard,
  nowMilliseconds: number,
  settings: WindowSettings,
): boolean => {
  const phase = readMyShiftPhase(card, nowMilliseconds, settings);

  return (
    phase === null ||
    (phase === 'CHECK_OUT_DUE' &&
      nowMilliseconds >
        Date.parse(card.autoClosesAt) + AUTO_CLOSE_GRACE_MILLISECONDS)
  );
};

export type MyShiftClock = {
  phase: MyShiftPhase | null;
  secondsToStart: number;
  canCheckIn: boolean;
  lateMinutes: number;
  onDutyMinutes: number;
  remainingMinutes: number;
  // Where the check-in and now sit on the scheduled window, 0–100.
  checkInPercent: number;
  nowPercent: number;
};

export const readMyShiftClock = (
  card: MyShiftCard,
  nowMilliseconds: number,
  settings: WindowSettings,
): MyShiftClock => {
  const startsAt = Date.parse(card.startsAt);
  const endsAt = Date.parse(card.endsAt);
  const duration = Math.max(1, endsAt - startsAt);
  const checkInAt = card.checkInAt === null ? null : Date.parse(card.checkInAt);
  const phase = readMyShiftPhase(card, nowMilliseconds, settings);
  const window = readCheckInWindow(card, settings);

  return {
    phase,
    secondsToStart: Math.max(
      0,
      Math.ceil((startsAt - nowMilliseconds) / MILLISECONDS_PER_SECOND),
    ),
    canCheckIn:
      (phase === 'BEFORE' || phase === 'LATE') &&
      nowMilliseconds >= window.opensAt &&
      nowMilliseconds <= window.closesAt,
    lateMinutes: Math.max(
      0,
      Math.floor((nowMilliseconds - startsAt) / MILLISECONDS_PER_MINUTE),
    ),
    onDutyMinutes:
      checkInAt === null
        ? 0
        : Math.max(
            0,
            Math.floor((nowMilliseconds - checkInAt) / MILLISECONDS_PER_MINUTE),
          ),
    remainingMinutes: Math.max(
      0,
      Math.ceil((endsAt - nowMilliseconds) / MILLISECONDS_PER_MINUTE),
    ),
    checkInPercent:
      checkInAt === null
        ? 0
        : clampPercent(((checkInAt - startsAt) / duration) * 100),
    nowPercent: clampPercent(((nowMilliseconds - startsAt) / duration) * 100),
  };
};

// Hours of the week holding `today`, OT left out as the 29h rule does. Worked
// counts only finished segments, at their payable minutes.
export const summarizeMyWeek = ({
  rows,
  weekStart,
  minWeeklyHours,
}: {
  rows: ShiftRow[];
  weekStart: string;
  minWeeklyHours: number;
}): MyShiftWeek => {
  const weekEnd = addDaysToIsoDate(weekStart, LAST_DAY_OFFSET);
  const inWeek = rows.filter(
    (row) =>
      row.date >= weekStart && row.date <= weekEnd && isActiveAssignment(row),
  );
  const weekRows = inWeek.filter((row) => row.source !== 'OT');
  const sumWorked = (finished: ShiftRow[]) =>
    finished.reduce(
      (total, row) =>
        row.status === 'COMPLETED' && row.checkOutAt !== null
          ? total + (row.workingMinutes ?? 0)
          : total,
      0,
    );

  return {
    weekStart,
    workedMinutes: sumWorked(weekRows),
    otWorkedMinutes: sumWorked(inWeek.filter((row) => row.source === 'OT')),
    registeredMinutes: weekRows.reduce(
      (total, row) => total + readRowMinutes(row),
      0,
    ),
    minWeeklyMinutes: minWeeklyHours * 60,
  };
};

// The bar scales to the largest of the three, so the minimum mark always fits.
export const readMyWeekBar = (
  week: MyShiftWeek,
): {
  workedPercent: number;
  registeredPercent: number;
  markPercent: number;
} => {
  const scale = Math.max(
    1,
    week.registeredMinutes,
    week.minWeeklyMinutes,
    week.workedMinutes,
  );

  return {
    workedPercent: clampPercent((week.workedMinutes / scale) * 100),
    registeredPercent: clampPercent((week.registeredMinutes / scale) * 100),
    markPercent: clampPercent((week.minWeeklyMinutes / scale) * 100),
  };
};

export const listMyUpcomingShifts = ({
  rows,
  now,
  excludeShiftId,
  limit,
}: {
  rows: ShiftRow[];
  now: Date;
  excludeShiftId: string | null;
  limit: number;
}): MyShiftUpcomingItem[] =>
  rows
    .filter((row) => isActiveAssignment(row))
    .filter(isScheduled)
    .filter(
      (row) =>
        row.id !== excludeShiftId &&
        row.status === 'UPCOMING' &&
        Date.parse(row.startsAt) > now.getTime(),
    )
    .sort(
      (left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt),
    )
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      date: row.date,
      templateName: row.templateName ?? row.templateCode,
      startTime: row.startTime,
      endTime: row.endTime,
      minutes: readRowMinutes(row),
    }));

const readHistoryKind = (row: ShiftRow): MyShiftHistoryItem['kind'] => {
  if (row.status === 'ABSENT') {
    return 'ABSENT';
  }

  if (row.status === 'AUTO_CLOSED') {
    return 'FORGOT_CHECK_OUT';
  }

  return (row.checkInLateMinutes ?? 0) > 0 ? 'LATE' : 'ON_TIME';
};

// Settled segments, newest first.
export const buildMyShiftHistory = ({
  rows,
  now,
  excludeShiftId,
  limit,
}: {
  rows: ShiftRow[];
  now: Date;
  excludeShiftId: string | null;
  limit: number;
}): MyShiftHistoryItem[] =>
  rows
    .filter(isScheduled)
    .filter(
      (row) =>
        row.memberId !== null &&
        row.id !== excludeShiftId &&
        HISTORY_STATUSES.includes(row.status) &&
        Date.parse(row.startsAt) <= now.getTime(),
    )
    .sort(
      (left, right) => Date.parse(right.startsAt) - Date.parse(left.startsAt),
    )
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      date: row.date,
      templateName: row.templateName ?? row.templateCode,
      checkInAt: row.checkInAt,
      checkOutAt: row.checkOutAt,
      lateMinutes:
        (row.checkInLateMinutes ?? 0) > 0 ? row.checkInLateMinutes : null,
      kind: readHistoryKind(row),
      isManuallyEdited: row.isManuallyEdited,
    }));

// The shift whose Crisp figures the side card shows: the card's once it has
// started, else the last one that did.
export const pickCrispShift = ({
  rows,
  card,
  now,
}: {
  rows: ShiftRow[];
  card: MyShiftCard | null;
  now: Date;
}): { row: ScheduledShift; isCurrent: boolean } | null => {
  const started = rows
    .filter((row) => isActiveAssignment(row))
    .filter(isScheduled)
    .filter((row) => Date.parse(row.startsAt) <= now.getTime())
    .sort(
      (left, right) => Date.parse(right.startsAt) - Date.parse(left.startsAt),
    );
  const cardRow =
    card === null || card.phase === 'BEFORE'
      ? undefined
      : started.find((row) => row.id === card.shiftId);

  if (cardRow !== undefined) {
    return {
      row: cardRow,
      isCurrent: card !== null && !FINISHED_PHASES.includes(card.phase),
    };
  }

  return started[0] === undefined
    ? null
    : { row: started[0], isCurrent: false };
};
