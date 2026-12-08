import { type ShiftRow } from './shift-row';

// A segment as the attendance table reads it (SHIFT_ATTENDANCE_SELECTION).
export type AttendanceShiftRow = Pick<
  ShiftRow,
  | 'id'
  | 'date'
  | 'status'
  | 'memberId'
  | 'shiftTemplateId'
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
  | 'attendanceSource'
  | 'isManuallyEdited'
  | 'autoClosedAt'
  | 'handoverNote'
>;

export type AttendanceRowView = AttendanceShiftRow & {
  memberName: string | null;
};
