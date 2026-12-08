import { type ShiftRow } from './shift-row';

// A segment as the timesheet reads it (TIMESHEET_SHIFT_SELECTION).
export type TimesheetShiftRow = Pick<
  ShiftRow,
  | 'id'
  | 'date'
  | 'memberId'
  | 'status'
  | 'templateCode'
  | 'templateName'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'endsAt'
  | 'checkInAt'
  | 'checkOutAt'
  | 'checkInLateMinutes'
  | 'workingMinutes'
  | 'rateMultiplier'
  | 'source'
  | 'isLateCancel'
  | 'previousStartTime'
  | 'previousEndTime'
  | 'cancelledViaRequest'
>;
