import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import { type ShiftRow } from '../types/shift-row';
import { type TimesheetValues } from '../types/timesheet-values';
import {
  type RateSpecialDay,
  resolveRateMultiplier,
} from './resolve-rate-multiplier.util';
import { getIctMonthValue } from './shift-calendar.util';
import { minutesBetween } from './shift-instant.util';
import { getScheduledMinutes } from './shift-time.util';

export type TimesheetShift = Pick<
  ShiftRow,
  | 'date'
  | 'memberId'
  | 'status'
  | 'startsAt'
  | 'endsAt'
  | 'checkInLateMinutes'
  | 'workingMinutes'
  | 'isLateCancel'
  | 'previousStartTime'
  | 'previousEndTime'
  | 'cancelledViaRequest'
>;

export type TimesheetWait = Pick<
  CrispResponseWaitRow,
  | 'customerMessageAt'
  | 'level'
  | 'memberIds'
  | 'isOutsideShift'
  | 'ignoredAt'
  | 'ignoredById'
>;

const HOLIDAY_15_MULTIPLIER = 1.5;
const HOLIDAY_2_MULTIPLIER = 2;
// Segments that carry no attendance: given up, or held by nobody.
const NON_ATTENDANCE_STATUSES = ['CANCELLED', 'OPEN', 'UNFILLED'];
// Outcomes of the minute tick: no check-in at all, or no check-out.
const MISSED_PUNCH_STATUSES = ['ABSENT', 'AUTO_CLOSED'];

const isInIctMonth = (instant: string | null, month: string): boolean =>
  instant !== null &&
  !Number.isNaN(Date.parse(instant)) &&
  getIctMonthValue(new Date(instant)) === month;

// Saved hours the member gave up: the window as first saved (the one before the
// first shrink) minus what is still held. A cancelled segment holds nothing,
// unless a request cancelled it: hours handed over through a request were
// never given up late.
export const readLateCancelLostMinutes = (shift: TimesheetShift): number => {
  const ownMinutes =
    shift.startsAt !== null && shift.endsAt !== null
      ? minutesBetween(shift.startsAt, shift.endsAt)
      : 0;
  const savedMinutes =
    shift.previousStartTime !== null && shift.previousEndTime !== null
      ? getScheduledMinutes(shift.previousStartTime, shift.previousEndTime)
      : ownMinutes;
  const heldMinutes =
    shift.status === 'CANCELLED' && !shift.cancelledViaRequest ? 0 : ownMinutes;

  return Math.max(0, savedMinutes - heldMinutes);
};

const isCountedWait = (
  wait: TimesheetWait,
  memberId: string,
  month: string,
): boolean =>
  (wait.memberIds ?? []).includes(memberId) &&
  !wait.isOutsideShift &&
  wait.ignoredAt === null &&
  wait.ignoredById === null &&
  isInIctMonth(wait.customerMessageAt, month);

// One member's figures for one ICT month, from rows the caller selected for
// the member or the whole team: anything outside the month or the member is
// dropped here, so the caller needs no exact query. The holiday rate comes
// from today's holiday list, not the row's stamp: a holiday added or changed
// after the row was written must still pay (AC-25).
export const computeMonthlyTimesheet = ({
  month,
  memberId,
  shifts,
  waits,
  holidays,
}: {
  month: string;
  memberId: string;
  shifts: TimesheetShift[];
  waits: TimesheetWait[];
  holidays: RateSpecialDay[];
}): TimesheetValues => {
  let shiftCount = 0;
  let regularMinutes = 0;
  let holiday15Minutes = 0;
  let holiday2Minutes = 0;
  let lateCount = 0;
  let lateMinutes = 0;
  let missedPunchCount = 0;
  let lateCancelCount = 0;
  let lateCancelMinutes = 0;

  const memberShifts = shifts.filter(
    (shift) =>
      shift.memberId === memberId && isInIctMonth(shift.startsAt, month),
  );

  for (const shift of memberShifts) {
    if (shift.isLateCancel) {
      lateCancelCount += 1;
      lateCancelMinutes += readLateCancelLostMinutes(shift);
    }

    if (NON_ATTENDANCE_STATUSES.includes(shift.status)) {
      continue;
    }

    if (shift.checkInLateMinutes !== null && shift.checkInLateMinutes > 0) {
      lateCount += 1;
      lateMinutes += shift.checkInLateMinutes;
    }

    if (MISSED_PUNCH_STATUSES.includes(shift.status)) {
      missedPunchCount += 1;
    }

    if (shift.status !== 'COMPLETED') {
      continue;
    }

    const workedMinutes = Math.max(0, shift.workingMinutes ?? 0);

    shiftCount += 1;

    const rateMultiplier = resolveRateMultiplier(holidays, shift.date);

    if (rateMultiplier === HOLIDAY_2_MULTIPLIER) {
      holiday2Minutes += workedMinutes;
    } else if (rateMultiplier === HOLIDAY_15_MULTIPLIER) {
      holiday15Minutes += workedMinutes;
    } else {
      regularMinutes += workedMinutes;
    }
  }

  const memberWaits = waits.filter((wait) =>
    isCountedWait(wait, memberId, month),
  );

  return {
    shiftCount,
    regularMinutes,
    holiday15Minutes,
    holiday2Minutes,
    // Spec 9: regular + holiday x1.5 * 1.5 + holiday x2 * 2.
    convertedMinutes: Math.round(
      regularMinutes +
        holiday15Minutes * HOLIDAY_15_MULTIPLIER +
        holiday2Minutes * HOLIDAY_2_MULTIPLIER,
    ),
    lateCount,
    lateMinutes,
    missedPunchCount,
    lateCancelCount,
    lateCancelMinutes,
    slowReplyCount: memberWaits.filter((wait) => wait.level === 'SLOW').length,
    verySlowReplyCount: memberWaits.filter((wait) => wait.level === 'VERY_SLOW')
      .length,
  };
};
