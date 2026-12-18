import { type PlannedNotification } from '../types/planned-notification';
import {
  buildRegistrationReminder,
  formatDayLabel,
} from './build-tick-notification.util';
import { formatDayMonth } from './format-day-month.util';
import { addDaysToIsoDate } from './shift-calendar.util';
import { type EmptySlotSummary } from './summarize-tick-week.util';
import {
  formatMinutesOfDay,
  getIctMinutesOfDay,
  getTodayIct,
} from './shift-time.util';
import { getWeekStart } from './shift-week-window.util';

export type ScheduleRemindMode = 'EMPTY_SLOTS' | 'NOT_SUBMITTED';

type AssignedShift = {
  id: string;
  date: string;
  templateCode: string | null;
  templateName: string | null;
  startTime: string | null;
  endTime: string | null;
};

const LAST_DAY_OFFSET = 6;

// A manual reminder may be sent again later, but a double click in the same
// ICT minute must not send twice.
export const formatIctMinuteKey = (now: Date): string =>
  `${getTodayIct(now)}T${formatMinutesOfDay(getIctMinutesOfDay(now))}`;

const formatWeekRange = (weekStart: string): string =>
  `${formatDayMonth(weekStart)}–${formatDayMonth(addDaysToIsoDate(weekStart, LAST_DAY_OFFSET))}`;

// Composed on the server and never passed through t(), so it is Vietnamese.
export const planAssignNotice = ({
  shift,
  memberId,
  actorMemberId,
}: {
  shift: AssignedShift;
  memberId: string;
  actorMemberId: string;
}): PlannedNotification => ({
  kind: 'SHIFT_ASSIGNED',
  title: `Bạn được gán ca ${shift.templateName ?? shift.templateCode ?? ''} ${formatDayLabel(shift.date)}`,
  body: `Quản lý đã gán bạn vào ca ${shift.templateCode ?? ''} ${shift.startTime ?? ''}–${shift.endTime ?? ''} ngày ${formatDayLabel(shift.date)}.`,
  link: `#tab=my-shift&shift=${shift.id}`,
  recipients: [memberId],
  includeCtvGroup: false,
  dedupeKey: `assign:${shift.id}`,
  actorMemberId,
});

export const planOtNotice = ({
  shift,
  memberId,
  rateMultiplier,
  actorMemberId,
}: {
  shift: AssignedShift;
  memberId: string;
  rateMultiplier: number;
  actorMemberId: string;
}): PlannedNotification => ({
  kind: 'SHIFT_OT_ADDED',
  title: `Bạn được thêm ca OT ${formatDayLabel(shift.date)}`,
  body: `Quản lý đã thêm ca OT ${shift.startTime ?? ''}–${shift.endTime ?? ''} ngày ${formatDayLabel(shift.date)}${rateMultiplier > 1 ? ` (ngày lễ ×${rateMultiplier})` : ''}.`,
  link: `#tab=my-shift&shift=${shift.id}`,
  recipients: [memberId],
  includeCtvGroup: false,
  dedupeKey: `ot:${shift.id}`,
  actorMemberId,
});

// "Nhắc team nhận ca": one CTV group post listing the week's open required
// slots. The running week's are claimed on the requests tab, the next week's
// registered.
export const planEmptySlotsReminder = ({
  weekStart,
  emptySlots,
  isRegistrationWeek,
  actorMemberId,
  now,
}: {
  weekStart: string;
  emptySlots: EmptySlotSummary[];
  isRegistrationWeek: boolean;
  actorMemberId: string;
  now: Date;
}): PlannedNotification => {
  const emptyCount = emptySlots.reduce(
    (total, slot) => total + slot.missingCount,
    0,
  );
  const isRunningWeek = weekStart === getWeekStart(getTodayIct(now));

  return {
    kind: 'SCHEDULE_EMPTY_SLOTS',
    title: `Cần người nhận ca tuần ${formatWeekRange(weekStart)}`,
    body: [
      `Còn ${emptyCount} chỗ ca bắt buộc trống:`,
      ...emptySlots.map(
        (slot) =>
          `- ${formatDayLabel(slot.date)} ${slot.templateLabel}${slot.missingCount > 1 ? ` (thiếu ${slot.missingCount})` : ''}`,
      ),
      isRunningWeek
        ? 'Ai nhận được, bấm Nhận thay ở tab Đơn từ trên CRM.'
        : 'Ai nhận được, báo quản lý hoặc đăng kí trên CRM.',
    ].join('\n'),
    link: isRunningWeek
      ? '#tab=requests'
      : isRegistrationWeek
        ? '#tab=register'
        : '#tab=team-schedule',
    recipients: [],
    includeCtvGroup: true,
    dedupeKey: `schedule-remind-empty:${weekStart}:${formatIctMinuteKey(now)}`,
    actorMemberId,
  };
};

// "Nhắc qua Mattermost": the Sunday reminder's text, to each CS who has not
// submitted; notify() writes one message per recipient.
export const planNotSubmittedReminder = ({
  weekStart,
  deadline,
  memberIds,
  actorMemberId,
  now,
}: {
  weekStart: string;
  deadline: string;
  memberIds: string[];
  actorMemberId: string;
  now: Date;
}): PlannedNotification => ({
  ...buildRegistrationReminder({ weekStart, deadline }),
  recipients: memberIds,
  includeCtvGroup: false,
  dedupeKey: `schedule-remind-registration:${weekStart}:${formatIctMinuteKey(now)}`,
  actorMemberId,
});

const formatEditedShift = (shift: AssignedShift): string =>
  `${shift.templateName ?? shift.templateCode ?? 'Ca'} ${shift.startTime ?? ''}–${shift.endTime ?? ''} ${formatDayLabel(shift.date)}`;

// A manager's schedule edit, told to whoever it touches: the CS who lost the
// shift, the CS who got it, or the same CS whose slot or hours moved. `after`
// is null when the CS was taken off and nobody holds it now.
export const planEditNotices = ({
  before,
  after,
  actorMemberId,
  now,
}: {
  before: AssignedShift & { memberId: string };
  after: (AssignedShift & { memberId: string }) | null;
  actorMemberId: string;
  now: Date;
}): PlannedNotification[] => {
  const keySuffix = `${before.id}:${now.getTime()}`;
  const base = { includeCtvGroup: false, actorMemberId };

  if (after === null || after.memberId !== before.memberId) {
    return [
      {
        ...base,
        kind: 'SHIFT_UNASSIGNED',
        title: `Bạn không còn ca ${before.templateName ?? before.templateCode ?? ''} ${formatDayLabel(before.date)}`,
        body: `Quản lý đã bỏ bạn khỏi ca ${formatEditedShift(before)}.`,
        link: '#tab=my-shift',
        recipients: [before.memberId],
        dedupeKey: `edit-unassign:${keySuffix}`,
      },
      ...(after === null
        ? []
        : [
            {
              ...base,
              kind: 'SHIFT_ASSIGNED',
              title: `Bạn được gán ca ${after.templateName ?? after.templateCode ?? ''} ${formatDayLabel(after.date)}`,
              body: `Quản lý đã gán bạn vào ca ${formatEditedShift(after)}.`,
              link: `#tab=my-shift&shift=${after.id}`,
              recipients: [after.memberId],
              dedupeKey: `edit-assign:${keySuffix}`,
            },
          ]),
    ];
  }

  const beforeLabel = formatEditedShift(before);
  const afterLabel = formatEditedShift(after);

  return beforeLabel === afterLabel
    ? []
    : [
        {
          ...base,
          kind: 'SHIFT_EDITED',
          title: `Ca ${formatDayLabel(before.date)} của bạn đã được sửa`,
          body: `Quản lý đã đổi ca ${beforeLabel} thành ${afterLabel}.`,
          link: `#tab=my-shift&shift=${after.id}`,
          recipients: [after.memberId],
          dedupeKey: `edit:${keySuffix}`,
        },
      ];
};
