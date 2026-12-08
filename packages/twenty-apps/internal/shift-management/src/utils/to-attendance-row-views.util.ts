import {
  type AttendanceRowView,
  type AttendanceShiftRow,
} from '../types/attendance-shift-row';

export const toAttendanceRowViews = (
  rows: AttendanceShiftRow[],
  memberNameById: Map<string, string | null>,
): AttendanceRowView[] =>
  rows.map((row) => ({
    ...row,
    memberName:
      row.memberId === null ? null : (memberNameById.get(row.memberId) ?? null),
  }));
