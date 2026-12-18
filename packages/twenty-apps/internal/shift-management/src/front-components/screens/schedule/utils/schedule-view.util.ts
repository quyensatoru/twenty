import {
  type ScheduleEmptySlot,
  type ScheduleItem,
  type ScheduleItemState,
  type ScheduleMemberHours,
  type ScheduleMonthDay,
} from '../../../../types/schedule-overview';
import { formatDayMonth } from '../../../../utils/format-day-month.util';
import { PLANNED_SHIFT_ID_PREFIX } from '../../../../utils/plan-virtual-fixed-rows.util';
import { buildIctMonthCalendar } from '../../../../utils/shift-calendar.util';
import {
  formatMinutesOfDay,
  getIctMinutesOfDay,
  getTodayIct,
} from '../../../../utils/shift-time.util';

export type ScheduleTone =
  'ok' | 'late' | 'miss' | 'live' | 'plan' | 'empty' | 'optional';

export const readScheduleItemTone = (
  state: ScheduleItemState,
): ScheduleTone => {
  switch (state) {
    case 'ON_TIME':
      return 'ok';
    case 'LATE':
    case 'NEEDS_COVER':
      return 'late';
    case 'FORGOT_CHECK_OUT':
    case 'ABSENT':
    case 'NOT_CHECKED_IN':
      return 'miss';
    case 'ON_DUTY':
      return 'live';
    case 'UPCOMING':
      return 'plan';
    case 'OPEN':
    case 'EMPTY':
      return 'empty';
    case 'OPTIONAL':
      return 'optional';
  }
};

// Planned rows of later weeks are not stored yet, so there is nothing to edit.
export const isEditableScheduleItem = (item: ScheduleItem): boolean =>
  item.state === 'UPCOMING' &&
  item.memberId !== null &&
  item.shiftId !== null &&
  !item.shiftId.startsWith(PLANNED_SHIFT_ID_PREFIX);

// A member filter keeps that member's own segments; the gaps belong to nobody.
export const filterScheduleItems = (
  items: ScheduleItem[],
  memberId: string | null,
): ScheduleItem[] =>
  memberId === null
    ? items
    : items.filter((item) => item.memberId === memberId);

// '2026-12-03T06:40:00Z' -> '03/12 13:40' in ICT
export const formatDayMonthTime = (instant: string): string => {
  const at = new Date(instant);

  return `${formatDayMonth(getTodayIct(at))} ${formatMinutesOfDay(getIctMinutesOfDay(at))}`;
};

export const formatIctTime = (instant: string | null): string | null =>
  instant === null
    ? null
    : formatMinutesOfDay(getIctMinutesOfDay(new Date(instant)));

const MILLISECONDS_PER_HOUR = 3_600_000;
const HOURS_PER_DAY = 24;

// How long before the shift a cancel came in: whole days, or hours under a day.
export const readLeadTime = (
  from: string,
  to: string | null,
): { days: number; hours: number } | null => {
  if (to === null) {
    return null;
  }

  const hours = Math.floor(
    (Date.parse(to) - Date.parse(from)) / MILLISECONDS_PER_HOUR,
  );

  return hours < 0 ? null : { days: Math.floor(hours / HOURS_PER_DAY), hours };
};

// The bar runs past the minimum so a full week does not read as a full bar,
// the same scale as the registration summary.
const BAR_SCALE_OVER_MINIMUM = 1.55;
const MINUTES_PER_HOUR = 60;

export type MemberHoursBar = ScheduleMemberHours & {
  percent: number;
  missingMinutes: number;
};

export type MemberHoursBars = {
  rows: MemberHoursBar[];
  markPercent: number;
  minimumMinutes: number;
  fullMinutes: number;
};

export const buildMemberHoursBars = ({
  memberHours,
  minWeeklyHours,
}: {
  memberHours: ScheduleMemberHours[];
  minWeeklyHours: number;
}): MemberHoursBars => {
  const minimumMinutes = minWeeklyHours * MINUTES_PER_HOUR;
  const fullMinutes = Math.max(
    Math.round((minimumMinutes * BAR_SCALE_OVER_MINIMUM) / MINUTES_PER_HOUR) *
      MINUTES_PER_HOUR,
    ...memberHours.map((member) => member.minutes),
    1,
  );

  return {
    rows: memberHours.map((member) => ({
      ...member,
      percent: Math.min(100, Math.round((member.minutes / fullMinutes) * 100)),
      missingMinutes: Math.max(0, minimumMinutes - member.minutes),
    })),
    markPercent: Math.round((minimumMinutes / fullMinutes) * 100),
    minimumMinutes,
    fullMinutes,
  };
};

const ASSIGNABLE_ITEM_STATES: ScheduleItemState[] = ['EMPTY', 'OPEN'];

// The empty slot a manager assigns by clicking an Empty or Open cell item:
// an open piece by its row, a whole seat by template, day and window.
export const findItemEmptySlot = ({
  item,
  shiftTemplateId,
  date,
  emptySlots,
}: {
  item: ScheduleItem;
  shiftTemplateId: string | null;
  date: string;
  emptySlots: ScheduleEmptySlot[];
}): ScheduleEmptySlot | null => {
  if (
    shiftTemplateId === null ||
    !ASSIGNABLE_ITEM_STATES.includes(item.state)
  ) {
    return null;
  }

  const candidates = emptySlots.filter(
    (slot) =>
      slot.shiftTemplateId === shiftTemplateId &&
      slot.date === date &&
      slot.startTime === item.startTime &&
      slot.endTime === item.endTime,
  );

  return (
    candidates.find(
      (slot) =>
        slot.openShiftId !== null &&
        (slot.openShiftId === item.shiftId ||
          item.key.startsWith(`${slot.openShiftId}|`)),
    ) ??
    (item.shiftId === null
      ? candidates.find((slot) => slot.openShiftId === null)
      : undefined) ??
    null
  );
};

export const countMissingSeats = (emptySlots: ScheduleEmptySlot[]): number =>
  emptySlots.reduce((total, slot) => total + slot.missingCount, 0);

// Monday-first weeks of the month, null where a week runs outside it.
export const buildMonthWeeks = (
  month: string,
  monthDays: ScheduleMonthDay[],
): (ScheduleMonthDay | null)[][] => {
  const dayByDate = new Map(monthDays.map((day) => [day.date, day]));

  return buildIctMonthCalendar(month).weeks.map((week) =>
    week.map((date) => (date === null ? null : (dayByDate.get(date) ?? null))),
  );
};

export const percentOf = (part: number, whole: number): number =>
  whole <= 0 ? 0 : Math.min(100, Math.round((part / whole) * 100));
