import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { NON_ATTENDANCE_STATUSES } from './derive-attendance.util';
import { type ShiftCommandAction } from './parse-shift-command.util';
import { addDaysToIsoDate } from './shift-calendar.util';
import { getTodayIct } from './shift-time.util';
import {
  readCheckInWindow,
  validateCheckIn,
  validateCheckOut,
} from './validate-attendance-action.util';

const readStartMillis = (row: ShiftRow): number =>
  row.startsAt === null ? Number.POSITIVE_INFINITY : Date.parse(row.startsAt);

const hasCode = (row: ShiftRow, code: string): boolean =>
  row.templateCode?.toLowerCase() === code.toLowerCase();

// Which of the member's own rows `!shift <action> <code>` means. Templates can
// share a code (Đêm and Đêm thêm), so the code alone never picks a row: the day
// and the member narrow it, then a row whose punch is open now wins, else the
// nearest one, so the caller reports its real rejection rather than "no shift".
export const pickCommandShift = ({
  rows,
  memberId,
  action,
  code,
  now,
  settings,
}: {
  rows: ShiftRow[];
  memberId: string;
  action: ShiftCommandAction;
  code: string;
  now: Date;
  settings: ShiftSettings;
}): ShiftRow | null => {
  const today = getTodayIct(now);
  const tomorrow = addDaysToIsoDate(today, 1);
  const yesterday = addDaysToIsoDate(today, -1);

  // Tomorrow's row only once its check-in window has opened (the 00:00 shift
  // from 23:45); yesterday's only to finish a shift that ran past midnight.
  const isOnTheDay = (row: ShiftRow): boolean => {
    if (row.date === today) {
      return true;
    }

    if (row.date === tomorrow) {
      return (
        action === 'checkin' &&
        row.startsAt !== null &&
        row.endsAt !== null &&
        readCheckInWindow(
          { startsAt: row.startsAt, endsAt: row.endsAt },
          settings,
        ).opensAt <= now.getTime()
      );
    }

    return (
      row.date === yesterday &&
      action === 'checkout' &&
      row.status === 'IN_PROGRESS'
    );
  };

  const candidates = rows
    .filter(
      (row) =>
        row.memberId === memberId &&
        !NON_ATTENDANCE_STATUSES.includes(row.status) &&
        hasCode(row, code) &&
        isOnTheDay(row),
    )
    .sort((left, right) => readStartMillis(left) - readStartMillis(right));

  const isPunchOpen = (row: ShiftRow): boolean =>
    action === 'checkin'
      ? validateCheckIn({ shift: row, settings, now }).ok
      : validateCheckOut({
          shift: row,
          settings,
          now,
          crispNotesConfirmed: false,
          handoverNote: null,
          skipCrispNoteGate: true,
        }).ok;

  const hasNotEnded = (row: ShiftRow): boolean =>
    row.endsAt === null || Date.parse(row.endsAt) >= now.getTime();

  return (
    candidates.find(isPunchOpen) ??
    candidates.find(hasNotEnded) ??
    candidates[candidates.length - 1] ??
    null
  );
};
