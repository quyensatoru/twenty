import { type ShiftRow } from '../types/shift-row';
import { type ShiftCommandAction } from './parse-shift-command.util';
import {
  formatMinutesOfDay,
  formatWorkingHours,
  getIctMinutesOfDay,
} from './shift-time.util';

const formatIctClock = (instant: string | null): string | null =>
  instant === null
    ? null
    : formatMinutesOfDay(getIctMinutesOfDay(new Date(instant)));

// The chat reply to a punch that was recorded, from the row the write returned.
export const buildShiftCommandReply = ({
  action,
  shift,
}: {
  action: ShiftCommandAction;
  shift: ShiftRow;
}): string => {
  const shiftLabel = shift.templateCode ?? shift.name;

  if (action === 'checkin') {
    const clock = formatIctClock(shift.checkInAt);
    const lateNote =
      shift.checkInLateMinutes === null
        ? ''
        : ` Bạn vào muộn ${shift.checkInLateMinutes} phút.`;

    return `Đã check-in ca ${shiftLabel}${clock === null ? '' : ` lúc ${clock}`}.${lateNote}`;
  }

  const clock = formatIctClock(shift.checkOutAt);
  const workedNote =
    shift.workingMinutes === null
      ? ''
      : ` Giờ tính công: ${formatWorkingHours(shift.workingMinutes)}.`;

  return `Đã check-out ca ${shiftLabel}${clock === null ? '' : ` lúc ${clock}`}.${workedNote}`;
};
