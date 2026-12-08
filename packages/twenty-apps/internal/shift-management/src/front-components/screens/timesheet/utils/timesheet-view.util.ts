import {
  type TimesheetDetailShift,
  type TimesheetOverview,
  type TimesheetRowEntry,
} from '../../../../types/timesheet-overview';
import { type TimesheetValues } from '../../../../types/timesheet-values';
import { addDaysToIsoDate } from '../../../../utils/shift-calendar.util';
import { getTodayIct } from '../../../../utils/shift-time.util';
import { getWeekStart } from '../../../../utils/shift-week-window.util';
import { formatHours } from '../../register/utils/registration-status.util';

const WEEK_LAST_DAY_OFFSET = 6;
// The timesheet counts worked hours of completed segments only.
const WORKED_STATUS = 'COMPLETED';

export type TimesheetStepState = 'DONE' | 'CURRENT' | 'TODO';

export type TimesheetSteps = {
  compute: { state: TimesheetStepState; at: string | null };
  lock: { state: TimesheetStepState; at: string | null };
  confirm: {
    state: TimesheetStepState;
    confirmedCount: number;
    memberCount: number;
    // The last day a member can answer, YYYY-MM-DD ICT.
    deadlineDate: string;
    isClosed: boolean;
    // The caller's own row was reopened after the month deadline.
    isReopenedPastDeadline: boolean;
  };
  send: { state: TimesheetStepState };
};

// Spec 9 steps. The steps can finish out of order (members may confirm before
// the lock); the first unfinished one is the current one.
export const readTimesheetSteps = (
  overview: Pick<
    TimesheetOverview,
    | 'computedAt'
    | 'isLocked'
    | 'lockedAt'
    | 'memberCount'
    | 'confirmationCounts'
    | 'confirmClosesAt'
    | 'isConfirmationOpen'
  >,
  // A CS reads their own row: a reopened row stays open past the deadline.
  ownRow?: Pick<TimesheetRowEntry, 'isConfirmationOpen'> | null,
): TimesheetSteps => {
  const hasRows = overview.memberCount > 0;
  const isClosed =
    ownRow === undefined || ownRow === null
      ? !overview.isConfirmationOpen
      : !ownRow.isConfirmationOpen;
  const done = [
    hasRows && overview.computedAt !== null,
    overview.isLocked,
    hasRows &&
      (overview.confirmationCounts.confirmed === overview.memberCount ||
        isClosed),
    false,
  ];
  const currentIndex = done.indexOf(false);
  const readState = (index: number): TimesheetStepState =>
    done[index] ? 'DONE' : index === currentIndex ? 'CURRENT' : 'TODO';

  return {
    compute: { state: readState(0), at: overview.computedAt },
    lock: { state: readState(1), at: overview.lockedAt },
    confirm: {
      state: readState(2),
      confirmedCount: overview.confirmationCounts.confirmed,
      memberCount: overview.memberCount,
      deadlineDate: getTodayIct(
        new Date(Date.parse(overview.confirmClosesAt) - 1),
      ),
      isClosed,
      isReopenedPastDeadline: !isClosed && !overview.isConfirmationOpen,
    },
    send: { state: readState(3) },
  };
};

export type TimesheetFigures = {
  shiftCount: number;
  regularHours: string;
  holiday15Hours: string;
  holiday2Hours: string;
  convertedHours: string;
  lateCount: number;
  lateMinutes: number;
  missedPunchCount: number;
  lateCancelCount: number;
  lateCancelHours: string;
  slowReplyCount: number;
  verySlowReplyCount: number;
};

// One table line, a member's or the total row's.
export const readTimesheetFigures = (
  values: TimesheetValues,
): TimesheetFigures => ({
  shiftCount: values.shiftCount,
  regularHours: formatHours(values.regularMinutes),
  holiday15Hours: formatHours(values.holiday15Minutes),
  holiday2Hours: formatHours(values.holiday2Minutes),
  convertedHours: formatHours(values.convertedMinutes),
  lateCount: values.lateCount,
  lateMinutes: values.lateMinutes,
  missedPunchCount: values.missedPunchCount,
  lateCancelCount: values.lateCancelCount,
  lateCancelHours: formatHours(values.lateCancelMinutes),
  slowReplyCount: values.slowReplyCount,
  verySlowReplyCount: values.verySlowReplyCount,
});

export type TimesheetConfirmationState =
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'REOPENED'
  | 'PENDING'
  | 'NOT_OPEN'
  | 'EXPIRED';

export const readConfirmationState = (
  row: Pick<
    TimesheetRowEntry,
    | 'confirmation'
    | 'isReopened'
    | 'isConfirmationOpen'
    | 'isBeforeConfirmation'
  >,
): TimesheetConfirmationState => {
  if (row.confirmation === 'CONFIRMED') {
    return 'CONFIRMED';
  }

  if (row.confirmation === 'DISPUTED') {
    return 'DISPUTED';
  }

  if (row.isReopened) {
    return 'REOPENED';
  }

  if (row.isConfirmationOpen) {
    return 'PENDING';
  }

  return row.isBeforeConfirmation ? 'NOT_OPEN' : 'EXPIRED';
};

export const listUnconfirmedRows = (
  rows: TimesheetRowEntry[],
): TimesheetRowEntry[] =>
  rows.filter((row) => row.confirmation !== 'CONFIRMED');

export type TimesheetDetailWeek = {
  weekStart: string;
  weekEnd: string;
  shifts: TimesheetDetailShift[];
  workedShiftCount: number;
  workedMinutes: number;
};

// "Bấm 1 dòng": the member's segments by Monday-to-Sunday week, in time order.
export const groupTimesheetDetail = (
  shifts: TimesheetDetailShift[],
): TimesheetDetailWeek[] => {
  const weeks = new Map<string, TimesheetDetailShift[]>();

  for (const shift of shifts) {
    const weekStart = getWeekStart(shift.date);

    weeks.set(weekStart, [...(weeks.get(weekStart) ?? []), shift]);
  }

  return [...weeks.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([weekStart, weekShifts]) => {
      const sorted = [...weekShifts].sort(
        (left, right) =>
          (left.startsAt ?? left.date).localeCompare(
            right.startsAt ?? right.date,
          ) || left.id.localeCompare(right.id),
      );
      const worked = sorted.filter((shift) => shift.status === WORKED_STATUS);

      return {
        weekStart,
        weekEnd: addDaysToIsoDate(weekStart, WEEK_LAST_DAY_OFFSET),
        shifts: sorted,
        workedShiftCount: worked.length,
        workedMinutes: worked.reduce(
          (total, shift) => total + Math.max(0, shift.workingMinutes ?? 0),
          0,
        ),
      };
    });
};
