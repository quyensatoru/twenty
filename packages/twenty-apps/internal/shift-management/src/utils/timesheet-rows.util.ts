import { type MonthlyTimesheetRow } from '../types/monthly-timesheet-row';
import { type TimesheetValues } from '../types/timesheet-values';

export type TimesheetRowView = MonthlyTimesheetRow & {
  memberName: string | null;
};

const TIMESHEET_VALUE_KEYS = [
  'shiftCount',
  'regularMinutes',
  'holiday15Minutes',
  'holiday2Minutes',
  'convertedMinutes',
  'lateCount',
  'lateMinutes',
  'missedPunchCount',
  'lateCancelCount',
  'lateCancelMinutes',
  'slowReplyCount',
  'verySlowReplyCount',
] as const satisfies readonly (keyof TimesheetValues)[];

// Nothing enforces one row per member and month; rows come oldest first, and
// the oldest is the one every later write updates.
export const pickRowPerMember = (
  rows: MonthlyTimesheetRow[],
): MonthlyTimesheetRow[] => {
  const seenMemberIds = new Set<string | null>();

  return rows.filter((row) => {
    if (seenMemberIds.has(row.memberId)) {
      return false;
    }

    seenMemberIds.add(row.memberId);

    return true;
  });
};

// Named members first, A to Z; a member whose name is unknown goes last.
export const toTimesheetRowViews = (
  rows: MonthlyTimesheetRow[],
  memberNameById: Map<string, string | null>,
): TimesheetRowView[] =>
  rows
    .map((row) => ({
      ...row,
      memberName:
        row.memberId === null
          ? null
          : (memberNameById.get(row.memberId) ?? null),
    }))
    .sort(
      (left, right) =>
        Number(left.memberName === null) - Number(right.memberName === null) ||
        (left.memberName ?? left.memberId ?? '').localeCompare(
          right.memberName ?? right.memberId ?? '',
          'vi',
        ) ||
        left.id.localeCompare(right.id),
    );

export const sumTimesheetValues = (rows: TimesheetValues[]): TimesheetValues =>
  Object.fromEntries(
    TIMESHEET_VALUE_KEYS.map((key) => [
      key,
      rows.reduce((total, row) => total + row[key], 0),
    ]),
  ) as TimesheetValues;

export const countConfirmations = (
  rows: Pick<MonthlyTimesheetRow, 'confirmation'>[],
): { pending: number; confirmed: number; disputed: number } => ({
  pending: rows.filter((row) => row.confirmation === 'PENDING').length,
  confirmed: rows.filter((row) => row.confirmation === 'CONFIRMED').length,
  disputed: rows.filter((row) => row.confirmation === 'DISPUTED').length,
});

export const readTimesheetValues = (
  row: MonthlyTimesheetRow,
): TimesheetValues =>
  Object.fromEntries(
    TIMESHEET_VALUE_KEYS.map((key) => [key, row[key]]),
  ) as TimesheetValues;

export const areTimesheetValuesEqual = (
  left: TimesheetValues,
  right: TimesheetValues,
): boolean => TIMESHEET_VALUE_KEYS.every((key) => left[key] === right[key]);

export const hasTimesheetActivity = (values: TimesheetValues): boolean =>
  TIMESHEET_VALUE_KEYS.some((key) => values[key] > 0);
