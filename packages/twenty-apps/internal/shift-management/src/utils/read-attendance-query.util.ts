import { MAX_ATTENDANCE_RANGE_DAYS } from '../constants/query-limits';
import {
  type AttendanceFilter,
  isAttendanceFilter,
} from './filter-attendance-rows.util';
import { isRealIsoDate } from './is-real-iso-date.util';
import { addDaysToIsoDate, getIctWeekRange } from './shift-calendar.util';

export type AttendanceQuery = {
  fromDate: string;
  toDate: string;
  filter: AttendanceFilter;
  memberId: string | null;
  shiftTemplateId: string | null;
};

export type AttendanceQueryResult =
  | ({ ok: true } & AttendanceQuery)
  | { ok: false; error: string; values?: Record<string, number> };

const isMissing = (value: unknown): boolean =>
  value === undefined || value === null || value === '';

const readOptionalId = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

// Shared by the list and the export, so a CSV holds exactly the rows the table
// showed. No range means the current ICT week.
export const readAttendanceQuery = (
  query: Record<string, string | undefined>,
  now: Date,
): AttendanceQueryResult => {
  const { fromDate, toDate, filter } = query;

  if (isMissing(fromDate) !== isMissing(toDate)) {
    return { ok: false, error: 'fromDate and toDate are required together.' };
  }

  const week = getIctWeekRange(now);
  const range = isMissing(fromDate)
    ? { fromDate: week.fromDate, toDate: week.toDate }
    : { fromDate, toDate };

  if (!isRealIsoDate(range.fromDate) || !isRealIsoDate(range.toDate)) {
    return {
      ok: false,
      error: 'fromDate and toDate must be dates in the form YYYY-MM-DD.',
    };
  }

  if (range.fromDate > range.toDate) {
    return { ok: false, error: 'fromDate must not be after toDate.' };
  }

  if (
    range.toDate >
    addDaysToIsoDate(range.fromDate, MAX_ATTENDANCE_RANGE_DAYS - 1)
  ) {
    return {
      ok: false,
      error: 'The date range can be at most {maximumDays} days.',
      values: { maximumDays: MAX_ATTENDANCE_RANGE_DAYS },
    };
  }

  const resolvedFilter = isMissing(filter) ? 'ALL' : filter;

  if (!isAttendanceFilter(resolvedFilter)) {
    return {
      ok: false,
      error: 'filter must be ALL, LATE, MISSED_PUNCH, ABSENT or MANUAL.',
    };
  }

  return {
    ok: true,
    fromDate: range.fromDate,
    toDate: range.toDate,
    filter: resolvedFilter,
    memberId: readOptionalId(query.memberId),
    shiftTemplateId: readOptionalId(query.shiftTemplateId),
  };
};
