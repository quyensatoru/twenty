import { type AttendanceShiftRow } from '../types/attendance-shift-row';

export const ATTENDANCE_FILTERS = [
  'ALL',
  'LATE',
  'MISSED_PUNCH',
  'ABSENT',
  'MANUAL',
] as const;

export type AttendanceFilter = (typeof ATTENDANCE_FILTERS)[number];

export const isAttendanceFilter = (value: unknown): value is AttendanceFilter =>
  ATTENDANCE_FILTERS.some((filter) => filter === value);

type FilterableRow = Pick<
  AttendanceShiftRow,
  'status' | 'checkInLateMinutes' | 'isManuallyEdited'
>;

// MISSED_PUNCH is the forgotten check-out the minute tick closed; ABSENT (never
// checked in) is its own chip, as in the screen's filter row.
export const matchesAttendanceFilter = (
  row: FilterableRow,
  filter: AttendanceFilter,
): boolean => {
  switch (filter) {
    case 'ALL':
      return true;
    case 'LATE':
      return row.checkInLateMinutes !== null;
    case 'MISSED_PUNCH':
      return row.status === 'AUTO_CLOSED';
    case 'ABSENT':
      return row.status === 'ABSENT';
    case 'MANUAL':
      return row.isManuallyEdited;
  }
};

export const countAttendanceFilters = (
  rows: FilterableRow[],
): Record<AttendanceFilter, number> => ({
  ALL: rows.length,
  LATE: rows.filter((row) => matchesAttendanceFilter(row, 'LATE')).length,
  MISSED_PUNCH: rows.filter((row) =>
    matchesAttendanceFilter(row, 'MISSED_PUNCH'),
  ).length,
  ABSENT: rows.filter((row) => matchesAttendanceFilter(row, 'ABSENT')).length,
  MANUAL: rows.filter((row) => matchesAttendanceFilter(row, 'MANUAL')).length,
});
