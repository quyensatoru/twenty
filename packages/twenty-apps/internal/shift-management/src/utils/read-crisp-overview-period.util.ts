import { isRealIsoDate } from './is-real-iso-date.util';
import { addDaysToIsoDate } from './shift-calendar.util';
import { getShiftStartUtcMillis } from './shift-time.util';
import { getWeekStart } from './shift-week-window.util';
import {
  getMonthInstantRange,
  readTimesheetMonth,
} from './timesheet-month.util';

const DAYS_PER_WEEK = 7;

export type CrispOverviewPeriod = {
  kind: 'WEEK' | 'MONTH';
  // The Monday of a week request; null for a month.
  weekStart: string | null;
  // YYYY-MM of a month request; null for a week.
  month: string | null;
  days: string[];
  // The period as UTC instants: [startsAt, endsAt).
  startsAt: string;
  endsAt: string;
};

const listMonthDays = (month: string): string[] => {
  const days: string[] = [];

  for (
    let day = `${month}-01`;
    day.startsWith(month);
    day = addDaysToIsoDate(day, 1)
  ) {
    days.push(day);
  }

  return days;
};

// The Crisp screen asks for one ICT week (`weekStart`, the per-shift grid's
// view) or one ICT month (`month`, the per-CS table's Tháng view), never both.
export const readCrispOverviewPeriod = (query: {
  weekStart?: string;
  month?: string;
}):
  | { ok: true; period: CrispOverviewPeriod }
  | { ok: false; error: string } => {
  const hasWeek = query.weekStart !== undefined && query.weekStart !== '';
  const hasMonth = query.month !== undefined && query.month !== '';

  if (hasWeek === hasMonth) {
    return { ok: false, error: 'Pass exactly one of weekStart or month.' };
  }

  if (hasWeek) {
    const { weekStart } = query;

    if (!isRealIsoDate(weekStart) || getWeekStart(weekStart) !== weekStart) {
      return { ok: false, error: 'weekStart must be a Monday (YYYY-MM-DD).' };
    }

    return {
      ok: true,
      period: {
        kind: 'WEEK',
        weekStart,
        month: null,
        days: Array.from({ length: DAYS_PER_WEEK }, (_unused, index) =>
          addDaysToIsoDate(weekStart, index),
        ),
        startsAt: new Date(
          getShiftStartUtcMillis(weekStart, '00:00'),
        ).toISOString(),
        endsAt: new Date(
          getShiftStartUtcMillis(
            addDaysToIsoDate(weekStart, DAYS_PER_WEEK),
            '00:00',
          ),
        ).toISOString(),
      },
    };
  }

  const monthRequest = readTimesheetMonth(query.month, null);

  if (!monthRequest.ok) {
    return monthRequest;
  }

  const { month } = monthRequest;

  return {
    ok: true,
    period: {
      kind: 'MONTH',
      weekStart: null,
      month,
      days: listMonthDays(month),
      ...getMonthInstantRange(month),
    },
  };
};
