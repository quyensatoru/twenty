import { type ShiftRow } from '../types/shift-row';
import { NON_ATTENDANCE_STATUSES } from './derive-attendance.util';

export type AttendanceCheck = { ok: true } | { ok: false; error: string };

export type AttendanceEditable =
  | { ok: true; startsAt: string; endsAt: string }
  | { ok: false; error: string };

// A segment nobody holds, or one that was cancelled, has no attendance, and a
// legacy row (no startsAt/endsAt) has nothing to derive minutes from. A
// success carries the instants the derivation needs.
export const checkAttendanceEditable = (
  shift: Pick<ShiftRow, 'status' | 'memberId' | 'startsAt' | 'endsAt'>,
): AttendanceEditable => {
  if (shift.startsAt === null || shift.endsAt === null) {
    return {
      ok: false,
      error:
        'This shift has no scheduled start and end time, so attendance cannot be recorded.',
    };
  }

  if (
    shift.memberId === null ||
    NON_ATTENDANCE_STATUSES.includes(shift.status)
  ) {
    return {
      ok: false,
      error: 'A cancelled or unassigned shift has no attendance to edit.',
    };
  }

  return { ok: true, startsAt: shift.startsAt, endsAt: shift.endsAt };
};

// The pair a manager leaves on the row: a punch cannot be in the future, a
// check-out needs a check-in before it.
export const validateAttendancePunches = ({
  checkInAt,
  checkOutAt,
  now,
}: {
  checkInAt: string | null;
  checkOutAt: string | null;
  now: Date;
}): AttendanceCheck => {
  if (checkOutAt !== null && checkInAt === null) {
    return { ok: false, error: 'A check-out needs a check-in.' };
  }

  if (
    [checkInAt, checkOutAt].some(
      (punch) => punch !== null && Date.parse(punch) > now.getTime(),
    )
  ) {
    return {
      ok: false,
      error: 'A check-in or check-out cannot be in the future.',
    };
  }

  if (
    checkInAt !== null &&
    checkOutAt !== null &&
    Date.parse(checkOutAt) <= Date.parse(checkInAt)
  ) {
    return { ok: false, error: 'The check-out must be after the check-in.' };
  }

  return { ok: true };
};

const isSameInstant = (left: string | null, right: string | null): boolean =>
  left === null || right === null
    ? left === right
    : Date.parse(left) === Date.parse(right);

export const hasPunchChange = ({
  shift,
  checkInAt,
  checkOutAt,
}: {
  shift: Pick<ShiftRow, 'checkInAt' | 'checkOutAt'>;
  checkInAt: string | null;
  checkOutAt: string | null;
}): boolean =>
  !isSameInstant(shift.checkInAt, checkInAt) ||
  !isSameInstant(shift.checkOutAt, checkOutAt);
