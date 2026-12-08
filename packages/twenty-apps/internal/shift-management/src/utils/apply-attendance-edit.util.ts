import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { deriveAttendance } from './derive-attendance.util';

export type AttendanceEditPatch = {
  checkInAt: string | null;
  checkOutAt: string | null;
  status: string;
  workingMinutes: number | null;
  checkInLateMinutes: number | null;
  isManuallyEdited: true;
  attendanceSource: 'MANUAL';
};

// The row after a manager sets its punches. Status and minutes come from the
// same derivation the check-out uses, so a complete pair is COMPLETED with the
// normal working minutes and an auto-closed or absent row stays closed until
// both punches exist. The caller has already refused rows without instants.
export const applyAttendanceEdit = ({
  shift,
  checkInAt,
  checkOutAt,
  settings,
}: {
  shift: Pick<ShiftRow, 'status'> & { startsAt: string; endsAt: string };
  checkInAt: string | null;
  checkOutAt: string | null;
  settings: Pick<
    ShiftSettings,
    'lateAfterMinutes' | 'earlyCheckOutToleranceMinutes'
  >;
}): AttendanceEditPatch => ({
  ...deriveAttendance({ ...shift, checkInAt, checkOutAt }, settings),
  checkInAt,
  checkOutAt,
  isManuallyEdited: true,
  attendanceSource: 'MANUAL',
});
