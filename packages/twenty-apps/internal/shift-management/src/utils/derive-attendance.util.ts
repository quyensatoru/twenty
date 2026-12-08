import { type ShiftSettings } from '../types/shift-settings';
import { minutesBetween } from './shift-instant.util';

export type DerivedAttendance = {
  status: string;
  workingMinutes: number | null;
  checkInLateMinutes: number | null;
};

type AttendanceSettings = Pick<
  ShiftSettings,
  'lateAfterMinutes' | 'earlyCheckOutToleranceMinutes'
>;

type AttendanceShift = {
  status: string;
  startsAt: string;
  endsAt: string;
  checkInAt: string | null;
  checkOutAt: string | null;
};

const MILLISECONDS_PER_MINUTE = 60_000;

// Thresholds compare exact instants, like the Crisp levels: whole minutes
// would let up to 59 seconds past the limit through.
const isMoreThanMinutesApart = (
  from: string,
  to: string,
  minutes: number,
): boolean =>
  Date.parse(to) - Date.parse(from) > minutes * MILLISECONDS_PER_MINUTE;

// Rows that carry no attendance: a cancelled segment, or an open one nobody holds.
export const NON_ATTENDANCE_STATUSES = ['CANCELLED', 'OPEN', 'UNFILLED'];
// Outcomes of the minute tick; only a manager's complete in/out pair replaces them.
const TICK_CLOSED_STATUSES = ['ABSENT', 'AUTO_CLOSED'];

export const computeLateMinutes = ({
  startsAt,
  checkInAt,
  lateAfterMinutes,
}: {
  startsAt: string;
  checkInAt: string;
  lateAfterMinutes: number;
}): number | null => {
  return isMoreThanMinutesApart(startsAt, checkInAt, lateAfterMinutes)
    ? minutesBetween(startsAt, checkInAt)
    : null;
};

// The scheduled minutes of the segment: a late check-in never lowers them and
// a late check-out never raises them. Only a check-out earlier than the
// tolerance pays up to the check-out.
export const computeWorkingMinutes = ({
  startsAt,
  endsAt,
  checkOutAt,
  earlyCheckOutToleranceMinutes,
}: {
  startsAt: string;
  endsAt: string;
  checkOutAt: string;
  earlyCheckOutToleranceMinutes: number;
}): number =>
  isMoreThanMinutesApart(checkOutAt, endsAt, earlyCheckOutToleranceMinutes)
    ? Math.max(0, minutesBetween(startsAt, checkOutAt))
    : minutesBetween(startsAt, endsAt);

export const deriveAttendance = (
  shift: AttendanceShift,
  settings: AttendanceSettings,
): DerivedAttendance => {
  const { startsAt, endsAt, checkInAt, checkOutAt } = shift;
  const checkInLateMinutes =
    checkInAt === null
      ? null
      : computeLateMinutes({
          startsAt,
          checkInAt,
          lateAfterMinutes: settings.lateAfterMinutes,
        });

  if (checkInAt !== null && checkOutAt !== null) {
    return {
      status: 'COMPLETED',
      workingMinutes: computeWorkingMinutes({
        startsAt,
        endsAt,
        checkOutAt,
        earlyCheckOutToleranceMinutes: settings.earlyCheckOutToleranceMinutes,
      }),
      checkInLateMinutes,
    };
  }

  if (TICK_CLOSED_STATUSES.includes(shift.status)) {
    return { status: shift.status, workingMinutes: 0, checkInLateMinutes };
  }

  if (checkInAt !== null) {
    return { status: 'IN_PROGRESS', workingMinutes: null, checkInLateMinutes };
  }

  return { status: 'UPCOMING', workingMinutes: null, checkInLateMinutes: null };
};
