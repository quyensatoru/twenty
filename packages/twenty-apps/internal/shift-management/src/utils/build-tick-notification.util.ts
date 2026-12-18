import { type ShiftSettings } from '../types/shift-settings';
import { formatDayMonth } from './format-day-month.util';
import { formatIctDateTime } from './format-ict-date-time.util';
import { type ShiftTickAction, type TickShift } from './plan-tick-actions.util';
import { addDaysToIsoDate, getWeekdayIndex } from './shift-calendar.util';
import { minutesBetween } from './shift-instant.util';
import { type EmptySlotSummary } from './summarize-tick-week.util';
import { formatMinutesOfDay, getIctMinutesOfDay } from './shift-time.util';

export type TickNotificationText = {
  kind: string;
  title: string;
  body: string;
  link: string;
};

// The member's own text and the managers' text of one shift action; null
// where that side hears nothing.
export type ShiftTickNotification = {
  member: TickNotificationText | null;
  managers: TickNotificationText | null;
};

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_MINUTE = 60_000;
const LAST_DAY_OFFSET = 6;

const formatHours = (minutes: number): string =>
  `${Number((minutes / MINUTES_PER_HOUR).toFixed(1))}h`;

const formatWeekRange = (weekStart: string): string =>
  `${formatDayMonth(weekStart)}–${formatDayMonth(addDaysToIsoDate(weekStart, LAST_DAY_OFFSET))}`;

export const formatDayLabel = (date: string): string =>
  `${WEEKDAY_LABELS[getWeekdayIndex(date)]} ${formatDayMonth(date)}`;

const formatShiftLabel = (shift: TickShift): string =>
  `${shift.templateName ?? shift.templateCode ?? 'Ca'} ${shift.startTime ?? ''}–${shift.endTime ?? ''} ${formatDayLabel(shift.date)}`;

const formatClock = (instant: number): string =>
  formatMinutesOfDay(getIctMinutesOfDay(new Date(instant)));

const myShiftLink = (shift: TickShift): string =>
  `#tab=my-shift&shift=${shift.id}`;

const attendanceLink = (shift: TickShift): string =>
  `#tab=attendance&shift=${shift.id}`;

// Composed on the server and never passed through t(), so it is Vietnamese.
export const buildShiftTickNotification = ({
  action,
  memberName,
  settings,
  now,
}: {
  action: ShiftTickAction;
  memberName: string | null;
  settings: Pick<
    ShiftSettings,
    'autoCloseAfterMinutes' | 'uncoveredDeadlineHours'
  >;
  now: Date;
}): ShiftTickNotification => {
  const { shift } = action;
  const label = formatShiftLabel(shift);
  const person = memberName ?? 'Một CS';
  const startsAt = shift.startsAt ?? now.toISOString();
  const endsAt = shift.endsAt ?? now.toISOString();

  switch (action.type) {
    case 'REMIND_CHECK_IN':
      return {
        member: {
          kind: 'CHECK_IN_REMINDER',
          title: `Sắp tới ca ${label}`,
          body: `Ca bắt đầu lúc ${shift.startTime ?? ''}, nút Check-in đã mở. Xem ghi chú bàn giao của ca trước trên màn Ca của tôi.`,
          link: myShiftLink(shift),
        },
        managers: null,
      };
    case 'ALERT_NO_CHECK_IN': {
      const lateMinutes = minutesBetween(startsAt, now.toISOString());

      return {
        member: {
          kind: 'NO_CHECK_IN_ALERT',
          title: `Bạn chưa check-in ca ${label}`,
          body: `Ca bắt đầu lúc ${shift.startTime ?? ''}, đã qua ${lateMinutes} phút. Check-in ngay, hoặc báo quản lý nếu không vào được ca này.`,
          link: myShiftLink(shift),
        },
        managers: {
          kind: 'NO_CHECK_IN_ALERT',
          title: `${person} chưa check-in ca ${label}`,
          body: `Ca bắt đầu lúc ${shift.startTime ?? ''}, đã qua ${lateMinutes} phút mà chưa check-in.`,
          link: attendanceLink(shift),
        },
      };
    }
    case 'REMIND_END':
      return {
        member: {
          kind: 'CHECK_OUT_REMINDER',
          title: `Ca ${label} sắp kết thúc`,
          body: `Còn ${Math.max(0, minutesBetween(now.toISOString(), endsAt))} phút. Note các conversation còn tồn vào Chatwoot rồi check-out.`,
          link: myShiftLink(shift),
        },
        managers: null,
      };
    case 'REMIND_CHECK_OUT_AGAIN':
      return {
        member: {
          kind: 'CHECK_OUT_SECOND_REMINDER',
          title: `Bạn chưa check-out ca ${label}`,
          body: `Ca đã kết thúc lúc ${shift.endTime ?? ''}. Check-out ngay; tới ${formatClock(Date.parse(endsAt) + settings.autoCloseAfterMinutes * MILLISECONDS_PER_MINUTE)} ca sẽ tự đóng và ghi Quên check-out.`,
          link: myShiftLink(shift),
        },
        managers: null,
      };
    case 'AUTO_CLOSE':
      return {
        member: {
          kind: 'SHIFT_AUTO_CLOSED',
          title: `Ca ${label} đã tự đóng: Quên check-out`,
          body: `Quá ${settings.autoCloseAfterMinutes} phút sau giờ kết thúc mà chưa check-out, giờ công tạm 0. Gửi đơn chấm công bù để quản lý duyệt.`,
          link: myShiftLink(shift),
        },
        managers: {
          kind: 'SHIFT_AUTO_CLOSED',
          title: `${person}: ca ${label} tự đóng, Quên check-out`,
          body: `Quá ${settings.autoCloseAfterMinutes} phút sau giờ kết thúc mà chưa check-out. Giờ công tạm 0 tới khi duyệt chấm công bù.`,
          link: attendanceLink(shift),
        },
      };
    case 'MARK_UNFILLED':
      return {
        member: null,
        managers: {
          kind: 'SHIFT_UNFILLED',
          title: `Ca trống: ${label}`,
          body: `Còn dưới ${settings.uncoveredDeadlineHours} giờ tới ca mà chưa có người nhận. Đoạn ${shift.startTime ?? ''}–${shift.endTime ?? ''} đã chuyển thành Trống, cần quản lý gán CS.`,
          link: `#tab=schedule&shift=${shift.id}`,
        },
      };
    case 'ALERT_PENDING_LEAVE':
      return {
        member: null,
        managers: {
          kind: 'LEAVE_PENDING_NEAR_START',
          title: `Đơn xin nghỉ chưa duyệt: ${label}`,
          body: `Còn dưới ${settings.uncoveredDeadlineHours} giờ tới ca mà đơn xin nghỉ của ${person} chưa được duyệt. ${person} vẫn giữ ca ${shift.startTime ?? ''}–${shift.endTime ?? ''} tới khi quản lý duyệt hoặc từ chối.`,
          link: `#tab=requests&shift=${shift.id}`,
        },
      };
    case 'MARK_ABSENT':
      return { member: null, managers: null };
  }
};

export const buildRegistrationReminder = ({
  weekStart,
  deadline,
}: {
  weekStart: string;
  deadline: string;
}): TickNotificationText => ({
  kind: 'REGISTRATION_REMINDER',
  title: `Nhắc đăng kí ca tuần ${formatWeekRange(weekStart)}`,
  body: `Bạn chưa nộp đăng kí ca tuần sau. Hạn chót ${formatIctDateTime(new Date(deadline))}.`,
  link: '#tab=register',
});

export type DigestMemberHours = { name: string | null; minutes: number };

const formatEmptySlotLine = (slot: EmptySlotSummary): string =>
  `- ${formatDayLabel(slot.date)} ${slot.templateLabel}${slot.missingCount > 1 ? ` (thiếu ${slot.missingCount})` : ''}`;

export const buildDeadlineDigest = ({
  weekStart,
  emptySlots,
  membersUnderMinimum,
  minWeeklyHours,
}: {
  weekStart: string;
  emptySlots: EmptySlotSummary[];
  membersUnderMinimum: DigestMemberHours[];
  minWeeklyHours: number;
}): TickNotificationText => {
  const emptyCount = emptySlots.reduce(
    (total, slot) => total + slot.missingCount,
    0,
  );

  return {
    kind: 'REGISTRATION_DEADLINE_DIGEST',
    title: `Hết hạn đăng kí tuần ${formatWeekRange(weekStart)}`,
    body: [
      emptyCount === 0
        ? 'Không còn ca bắt buộc nào trống.'
        : `Còn ${emptyCount} chỗ ca bắt buộc trống:`,
      ...emptySlots.map(formatEmptySlotLine),
      membersUnderMinimum.length === 0
        ? `Không có CS nào dưới ${minWeeklyHours}h.`
        : `CS dưới ${minWeeklyHours}h:`,
      ...membersUnderMinimum.map(
        (member) =>
          `- ${member.name ?? 'Một CS'}: ${formatHours(member.minutes)}`,
      ),
    ].join('\n'),
    link: '#tab=schedule',
  };
};

export type WeeklySlowReplies = {
  name: string | null;
  slowCount: number;
  verySlowCount: number;
};

export const buildWeeklyReport = ({
  weekStart,
  filledSlots,
  requiredSlots,
  emptyUpcomingCount,
  slowReplies,
}: {
  weekStart: string;
  filledSlots: number;
  requiredSlots: number;
  emptyUpcomingCount: number;
  slowReplies: WeeklySlowReplies[];
}): TickNotificationText => {
  const previousWeekStart = addDaysToIsoDate(weekStart, -LAST_DAY_OFFSET - 1);

  return {
    kind: 'WEEKLY_REPORT',
    title: `Báo cáo đầu tuần ${formatWeekRange(weekStart)}`,
    body: [
      `Độ phủ ca tuần này: ${filledSlots}/${requiredSlots} chỗ bắt buộc đã có người${emptyUpcomingCount > 0 ? `, còn ${emptyUpcomingCount} chỗ trống` : ''}.`,
      slowReplies.length === 0
        ? `Tuần trước (${formatWeekRange(previousWeekStart)}) không có rep chậm.`
        : `Rep chậm tuần trước (${formatWeekRange(previousWeekStart)}):`,
      ...slowReplies.map(
        (member) =>
          `- ${member.name ?? 'Một CS'}: ${member.slowCount} rep chậm, ${member.verySlowCount} rep quá chậm`,
      ),
    ].join('\n'),
    link: '#tab=schedule',
  };
};
