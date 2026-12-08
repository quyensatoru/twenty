import { type MonthlyTimesheetRow } from './monthly-timesheet-row';

// The figures a month computes; confirmation and lock state stay on the row.
export type TimesheetValues = Pick<
  MonthlyTimesheetRow,
  | 'shiftCount'
  | 'regularMinutes'
  | 'holiday15Minutes'
  | 'holiday2Minutes'
  | 'convertedMinutes'
  | 'lateCount'
  | 'lateMinutes'
  | 'missedPunchCount'
  | 'lateCancelCount'
  | 'lateCancelMinutes'
  | 'slowReplyCount'
  | 'verySlowReplyCount'
>;
