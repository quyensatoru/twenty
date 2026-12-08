import {
  type AttendancePendingFix,
  type AttendanceRecord,
} from '../../../../types/attendance-overview';
import { readMinutesOfDay } from '../../../../utils/read-minutes-of-day.util';
import { addDaysToIsoDate } from '../../../../utils/shift-calendar.util';
import {
  formatMinutesOfDay,
  getIctMinutesOfDay,
  getTodayIct,
} from '../../../../utils/shift-time.util';

const MILLISECONDS_PER_MINUTE = 60_000;
const DAYS_PER_WEEK = 7;

const readIctMidnight = (date: string): number =>
  Date.parse(`${date}T00:00:00+07:00`);

// A typed HH:mm lands on the day that puts it nearest the shift window:
// '00:40' after a 19–24 shift is the next morning, '23:58' before a 00–05
// shift is the evening before. Null when the text is not a time.
export const resolvePunchInstant = ({
  startsAt,
  endsAt,
  time,
}: {
  startsAt: string;
  endsAt: string;
  time: string;
}): string | null => {
  const minutes = readMinutesOfDay(time.trim(), { allowEndOfDay: true });

  if (minutes === null) {
    return null;
  }

  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  const shiftDate = getTodayIct(new Date(startsAt));
  const distanceToShift = (instant: number) =>
    instant < start ? start - instant : instant > end ? instant - end : 0;
  const candidates = [-1, 0, 1].map(
    (offset) =>
      readIctMidnight(addDaysToIsoDate(shiftDate, offset)) +
      minutes * MILLISECONDS_PER_MINUTE,
  );
  const nearest = candidates.reduce((best, candidate) =>
    distanceToShift(candidate) < distanceToShift(best) ? candidate : best,
  );

  return new Date(nearest).toISOString();
};

// A check-out at the midnight that ends the shift day reads '24:00', as the
// templates write it.
export const formatPunchTime = (instant: string, shiftDate: string): string => {
  const at = new Date(instant);
  const minutes = getIctMinutesOfDay(at);

  return minutes === 0 && getTodayIct(at) > shiftDate
    ? '24:00'
    : formatMinutesOfDay(minutes);
};

export const shiftWeekStart = (weekStart: string, weeks: number): string =>
  addDaysToIsoDate(weekStart, weeks * DAYS_PER_WEEK);

export type AttendanceWorkingState =
  | { kind: 'MINUTES'; minutes: number }
  | { kind: 'COUNTING' }
  | { kind: 'AWAITING_FIX' }
  | { kind: 'NONE' };

export const readAttendanceWorkingState = (
  record: Pick<AttendanceRecord, 'status' | 'workingMinutes'>,
  hasPendingFix: boolean,
): AttendanceWorkingState => {
  if (record.status === 'IN_PROGRESS') {
    return { kind: 'COUNTING' };
  }

  if (hasPendingFix) {
    return { kind: 'AWAITING_FIX' };
  }

  return record.workingMinutes === null
    ? { kind: 'NONE' }
    : { kind: 'MINUTES', minutes: record.workingMinutes };
};

// What the drawer offers a manager. A pending fix is decided through its
// request; a forgotten check-out without one is closed at the scheduled end
// by a direct correction.
export type AttendanceDrawerActions = {
  approve:
    | { kind: 'FIX'; checkOutAt: string | null; checkInAt: string | null }
    | { kind: 'CLOSE_AT_END'; checkOutAt: string }
    | null;
  canEdit: boolean;
  canRefuse: boolean;
};

export const readAttendanceDrawerActions = ({
  record,
  pendingFix,
  canManage,
}: {
  record: Pick<AttendanceRecord, 'status' | 'endsAt' | 'isEditable'>;
  pendingFix: Pick<
    AttendancePendingFix,
    'proposedCheckInAt' | 'proposedCheckOutAt'
  > | null;
  canManage: boolean;
}): AttendanceDrawerActions => {
  if (!canManage || !record.isEditable) {
    return { approve: null, canEdit: false, canRefuse: false };
  }

  if (pendingFix !== null) {
    return {
      approve: {
        kind: 'FIX',
        checkInAt: pendingFix.proposedCheckInAt,
        checkOutAt: pendingFix.proposedCheckOutAt,
      },
      canEdit: true,
      canRefuse: true,
    };
  }

  return {
    approve:
      record.status === 'AUTO_CLOSED' && record.endsAt !== null
        ? { kind: 'CLOSE_AT_END', checkOutAt: record.endsAt }
        : null,
    canEdit: true,
    canRefuse: false,
  };
};

// Minutes past the scheduled end the tick closed the shift: what the setting
// was then, not now. Null when the row has no end to measure from.
export const readAutoCloseDelayMinutes = (
  record: Pick<AttendanceRecord, 'endsAt' | 'autoClosedAt'>,
): number | null =>
  record.endsAt === null || record.autoClosedAt === null
    ? null
    : Math.max(
        0,
        Math.floor(
          (Date.parse(record.autoClosedAt) - Date.parse(record.endsAt)) /
            MILLISECONDS_PER_MINUTE,
        ),
      );
