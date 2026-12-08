import { formatDayMonth } from './format-day-month.util';
import { formatIctDateTime } from './format-ict-date-time.util';
import { getScheduledMinutes } from './shift-time.util';

type LostShift = {
  id: string;
  date: string;
  templateCode: string | null;
  templateName: string | null;
  startTime: string | null;
  endTime: string | null;
  startsAt: string | null;
  savedAt: string | null;
};

export type ShiftLoss =
  | { kind: 'CANCELLED' }
  | { kind: 'SHRUNK'; newEndTime: string };

export type ShiftLossNotificationText = {
  title: string;
  body: string;
  link: string;
};

const MILLISECONDS_PER_HOUR = 3_600_000;
const MINUTES_PER_HOUR = 60;

// Composed on the server and never passed through t(), so it is Vietnamese.
// The CTV text exists only for a late loss: the group is asked to take over
// the hours that just became free.
export const buildShiftLossNotification = ({
  memberName,
  shift,
  loss,
  isLateCancel,
  now,
}: {
  memberName: string | null;
  shift: LostShift;
  loss: ShiftLoss;
  isLateCancel: boolean;
  now: Date;
}): {
  managers: ShiftLossNotificationText;
  ctvGroup: ShiftLossNotificationText | null;
} => {
  const person = memberName ?? 'Một CS';
  const dayMonth = formatDayMonth(shift.date);
  const shiftName = shift.templateName ?? shift.templateCode ?? 'ca';
  const startTime = shift.startTime ?? '';
  const endTime = shift.endTime ?? '';
  const label = isLateCancel ? 'Huỷ sát giờ: ' : '';
  const freedFromTime =
    loss.kind === 'SHRUNK' ? loss.newEndTime : shift.startTime;
  const freedHours = Number(
    (
      getScheduledMinutes(freedFromTime, shift.endTime) / MINUTES_PER_HOUR
    ).toFixed(2),
  );
  const cancelledAt = formatIctDateTime(now);
  const timeline =
    shift.savedAt === null
      ? `Huỷ lúc ${cancelledAt}`
      : `Đăng kí lúc ${formatIctDateTime(new Date(shift.savedAt))}, huỷ lúc ${cancelledAt}`;
  const hoursLeft =
    shift.startsAt === null
      ? ''
      : ` Còn ${Math.max(0, Math.floor((Date.parse(shift.startsAt) - now.getTime()) / MILLISECONDS_PER_HOUR))} giờ tới ca.`;
  const details = `Số giờ trống: ${freedHours}h. ${timeline}.${hoursLeft}`;

  const managers: ShiftLossNotificationText =
    loss.kind === 'CANCELLED'
      ? {
          title: `${label}${person} bỏ ca ${shiftName} ${dayMonth}`,
          body: `Ca ${shift.templateCode ?? ''} ${startTime}–${endTime} ngày ${dayMonth} đã bỏ đăng kí, ô ca thành trống. ${details}`,
          link: `#tab=schedule&shift=${shift.id}`,
        }
      : {
          title: `${label}${person} giảm giờ ca ${shiftName} ${dayMonth}`,
          body: `Ca ${shift.templateCode ?? ''} ngày ${dayMonth} giảm từ ${startTime}–${endTime} xuống ${startTime}–${loss.newEndTime}, ${loss.newEndTime}–${endTime} thành trống. ${details}`,
          link: `#tab=schedule&shift=${shift.id}`,
        };

  return {
    managers,
    ctvGroup: isLateCancel
      ? {
          title: `Cần người nhận thay: ca ${shiftName} ${dayMonth}`,
          body: `${freedFromTime ?? ''}–${endTime} (${shift.templateCode ?? ''}) đang trống. Ai nhận được, bấm Nhận thay.`,
          link: `#tab=requests&shift=${shift.id}`,
        }
      : null,
  };
};
