import { isRealIsoDate } from './is-real-iso-date.util';
import { addDaysToIsoDate, getMonthRange } from './shift-calendar.util';
import { getTodayIct } from './shift-time.util';
import { getWeekStart } from './shift-week-window.util';
import { isMonthValue } from './timesheet-month.util';

const LAST_DAY_OFFSET = 6;
const DAYS_PER_WEEK = 7;

export type ScheduleQuery =
  | {
      ok: true;
      mode: 'WEEK' | 'MONTH';
      weekStart: string | null;
      month: string | null;
      fromDate: string;
      toDate: string;
      // Every Monday whose week touches the range.
      weekStarts: string[];
      dates: string[];
    }
  | { ok: false; error: string };

const listDates = (fromDate: string, toDate: string): string[] => {
  const dates: string[] = [];

  for (let date = fromDate; date <= toDate; date = addDaysToIsoDate(date, 1)) {
    dates.push(date);
  }

  return dates;
};

const listWeekStarts = (fromDate: string, toDate: string): string[] => {
  const weekStarts: string[] = [];

  for (
    let weekStart = getWeekStart(fromDate);
    weekStart <= toDate;
    weekStart = addDaysToIsoDate(weekStart, DAYS_PER_WEEK)
  ) {
    weekStarts.push(weekStart);
  }

  return weekStarts;
};

// `?month=YYYY-MM` is the month view; otherwise one week, this ICT week by
// default.
export const readScheduleQuery = (
  parameters: { weekStart?: string; month?: string },
  now: Date,
): ScheduleQuery => {
  const { weekStart, month } = parameters;

  if (month !== undefined && month !== '') {
    if (!isMonthValue(month)) {
      return { ok: false, error: 'month must be in the form YYYY-MM.' };
    }

    const { fromDate, toDate } = getMonthRange(month);

    return {
      ok: true,
      mode: 'MONTH',
      weekStart: null,
      month,
      fromDate,
      toDate,
      weekStarts: listWeekStarts(fromDate, toDate),
      dates: listDates(fromDate, toDate),
    };
  }

  const resolvedWeekStart =
    weekStart === undefined || weekStart === ''
      ? getWeekStart(getTodayIct(now))
      : weekStart;

  if (
    !isRealIsoDate(resolvedWeekStart) ||
    getWeekStart(resolvedWeekStart) !== resolvedWeekStart
  ) {
    return { ok: false, error: 'weekStart must be a Monday (YYYY-MM-DD).' };
  }

  const toDate = addDaysToIsoDate(resolvedWeekStart, LAST_DAY_OFFSET);

  return {
    ok: true,
    mode: 'WEEK',
    weekStart: resolvedWeekStart,
    month: null,
    fromDate: resolvedWeekStart,
    toDate,
    weekStarts: [resolvedWeekStart],
    dates: listDates(resolvedWeekStart, toDate),
  };
};
