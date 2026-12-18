import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import { type RequestMessage } from '../types/request-message';
import { type ScheduleShiftRow } from '../types/schedule-shift-row';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { type ScheduleTemplate } from './build-schedule-grid.util';
import { formatDayMonth } from './format-day-month.util';
import { isRealIsoDate } from './is-real-iso-date.util';
import { readMinutesOfDay } from './read-minutes-of-day.util';
import {
  isActiveAssignment,
  isTemplateAllowedFor,
} from './registration-rows.util';
import { getWeekdayIndex } from './shift-calendar.util';
import { computeShiftInstants } from './shift-instant.util';
import { getWeekStart } from './shift-week-window.util';
import { countSlotSeats, listFreedPieces } from './slot-seats.util';
import {
  findOverlappingRow,
  overlapError,
} from './validate-schedule-assign.util';

type OwnRow = Parameters<typeof findOverlappingRow>[0]['memberRows'][number];

export type ScheduleEditShift = Pick<
  ShiftRow,
  | 'id'
  | 'date'
  | 'status'
  | 'memberId'
  | 'shiftTemplateId'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'source'
  | 'originShiftId'
>;

export type ScheduleEditTarget = {
  // Null takes the CS off the shift.
  memberId: string | null;
  date: unknown;
  startTime: unknown;
  endTime: unknown;
};

export type ScheduleEditCheck =
  | { ok: true; kind: 'REMOVE' }
  | {
      ok: true;
      kind: 'UPDATE';
      date: string;
      startTime: string;
      endTime: string;
      startsAt: string;
      endsAt: string;
      warnings: RequestMessage[];
    }
  | { ok: false; error: RequestMessage };

const fail = (
  message: string,
  values?: Record<string, string | number>,
): ScheduleEditCheck => ({
  ok: false,
  error: values === undefined ? { message } : { message, values },
});

const isOfferedOn = ({
  template,
  date,
  isHoliday,
}: {
  template: Pick<ScheduleTemplate, 'dayKind'>;
  date: string;
  isHoliday: boolean;
}): boolean =>
  template.dayKind === 'HOLIDAY_OT'
    ? isHoliday
    : (WEEK_DAY_INDEXES_BY_DAY_KIND[template.dayKind ?? ''] ?? []).includes(
        getWeekdayIndex(date),
      );

// A manager fixes a shift that has not started: another CS, another slot or
// day, other hours, or nobody. Worked shifts are fixed in Attendance instead,
// and a shift with a pending request is settled in Requests first. A piece of
// a takeover split may only change hands: its hours belong to the split.
export const validateScheduleEdit = ({
  shift,
  target,
  template,
  member,
  slotRows,
  memberRows,
  hasOpenRequest,
  isSplit,
  isHoliday,
  settings,
  now,
}: {
  shift: ScheduleEditShift;
  target: ScheduleEditTarget;
  // The slot the shift ends up on; null for OT without a template.
  template: ScheduleTemplate | null;
  member: Pick<ShiftMemberRow, 'isActive'> | null;
  // Rows of the target slot, without the edited shift.
  slotRows: ScheduleShiftRow[];
  // Rows of the target member around the date, without the edited shift.
  memberRows: OwnRow[];
  hasOpenRequest: boolean;
  isSplit: boolean;
  isHoliday: boolean;
  settings: Pick<ShiftSettings, 'weekendShiftsMax'>;
  now: Date;
}): ScheduleEditCheck => {
  if (
    shift.memberId === null ||
    shift.status !== 'UPCOMING' ||
    shift.startsAt === null ||
    Date.parse(shift.startsAt) <= now.getTime()
  ) {
    return fail(
      'Only a shift that has not started can be edited here. Fix worked hours in Attendance.',
    );
  }

  if (hasOpenRequest) {
    return fail(
      'This shift has a pending request. Settle it in Requests first.',
    );
  }

  if (target.memberId === null) {
    return { ok: true, kind: 'REMOVE' };
  }

  if (!isRealIsoDate(target.date)) {
    return fail('date must be a date in the form YYYY-MM-DD.');
  }

  const startMinutes = readMinutesOfDay(target.startTime, {
    allowEndOfDay: false,
  });
  const endMinutes = readMinutesOfDay(target.endTime, { allowEndOfDay: true });

  if (
    startMinutes === null ||
    endMinutes === null ||
    typeof target.startTime !== 'string' ||
    typeof target.endTime !== 'string'
  ) {
    return fail('Start and end must be times in the form HH:mm.');
  }

  if (endMinutes <= startMinutes) {
    return fail('The shift must end after it starts, on the same day.');
  }

  const { date, startTime, endTime } = target;
  const isSameSlot =
    date === shift.date && (template?.id ?? null) === shift.shiftTemplateId;
  const isSameWindow =
    startTime === shift.startTime && endTime === shift.endTime;

  if (isSplit && !(isSameSlot && isSameWindow)) {
    return fail(
      'This shift was split by a takeover. Only its CS can be changed here.',
    );
  }

  if (member === null || !member.isActive) {
    return fail('This person is not an active CS Shift member.');
  }

  const isOt = shift.source === 'OT';

  if (template === null) {
    if (!isOt) {
      return fail('Pick a shift template.');
    }
  } else if (!isOt) {
    if (!template.isActive || !isOfferedOn({ template, date, isHoliday })) {
      return fail('{template} is not offered on {date}.', {
        template: template.code,
        date: formatDayMonth(date),
      });
    }

    const templateStart = readMinutesOfDay(template.startTime, {
      allowEndOfDay: false,
    });
    const templateEnd = readMinutesOfDay(template.endTime, {
      allowEndOfDay: true,
    });

    if (
      templateStart !== null &&
      templateEnd !== null &&
      templateEnd > templateStart &&
      (startMinutes < templateStart || endMinutes > templateEnd)
    ) {
      return fail(
        'The hours must stay inside {template} {startTime}–{endTime}.',
        {
          template: template.code,
          startTime: template.startTime,
          endTime: template.endTime,
        },
      );
    }
  }

  const instants = computeShiftInstants({ date, startTime, endTime });

  if (Date.parse(instants.startsAt) <= now.getTime()) {
    return fail('This window has already started.');
  }

  if (
    template !== null &&
    !isOt &&
    !isSameSlot &&
    countSlotSeats(slotRows) >= template.headcount
  ) {
    return listFreedPieces(slotRows).length > 0
      ? fail(
          'Part of this shift is waiting for cover. Assign that piece instead.',
        )
      : fail('{template} on {date} is already taken.', {
          template: template.code,
          date: formatDayMonth(date),
        });
  }

  const overlapping = findOverlappingRow({
    memberId: target.memberId,
    memberRows,
    ...instants,
  });

  if (overlapping !== null) {
    return { ok: false, error: overlapError(overlapping) };
  }

  const warnings: RequestMessage[] = [];
  const memberId = target.memberId;

  if (template !== null && !isTemplateAllowedFor(template, memberId)) {
    warnings.push({
      message: 'This person is not on the allowed list of this shift.',
    });
  }

  const weekendIndexes = WEEK_DAY_INDEXES_BY_DAY_KIND.WEEKEND;

  if (!isOt && weekendIndexes.includes(getWeekdayIndex(date))) {
    const weekStart = getWeekStart(date);
    const weekendCount = memberRows.filter(
      (row) =>
        row.memberId === memberId &&
        isActiveAssignment(row) &&
        row.source !== 'OT' &&
        getWeekStart(row.date) === weekStart &&
        weekendIndexes.includes(getWeekdayIndex(row.date)),
    ).length;

    if (weekendCount + 1 > settings.weekendShiftsMax) {
      warnings.push({
        message: 'More than {maximum} weekend shifts this week.',
        values: { maximum: settings.weekendShiftsMax },
      });
    }
  }

  return {
    ok: true,
    kind: 'UPDATE',
    date,
    startTime,
    endTime,
    ...instants,
    warnings,
  };
};
