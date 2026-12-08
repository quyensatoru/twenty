import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import { type RequestMessage } from '../types/request-message';
import { type ScheduleShiftRow } from '../types/schedule-shift-row';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ShiftSettings } from '../types/shift-settings';
import { type ScheduleTemplate } from './build-schedule-grid.util';
import { formatDayMonth } from './format-day-month.util';
import {
  isActiveAssignment,
  isTemplateAllowedFor,
} from './registration-rows.util';
import { getWeekdayIndex } from './shift-calendar.util';
import { computeShiftInstants } from './shift-instant.util';
import { getWeekStart } from './shift-week-window.util';
import { countSlotSeats, listFreedPieces } from './slot-seats.util';

type OwnRow = Pick<
  ScheduleShiftRow,
  | 'id'
  | 'date'
  | 'status'
  | 'memberId'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'endsAt'
  | 'source'
>;

export type ScheduleWindowCheck =
  | { ok: true; warnings: RequestMessage[]; exceedsMaximum: boolean }
  | { ok: false; error: RequestMessage };

const fail = (
  message: string,
  values?: Record<string, string | number>,
): ScheduleWindowCheck => ({
  ok: false,
  error: values === undefined ? { message } : { message, values },
});

// The member's own live row that the window would run into, if any.
export const findOverlappingRow = ({
  memberId,
  memberRows,
  startsAt,
  endsAt,
}: {
  memberId: string;
  memberRows: OwnRow[];
  startsAt: string;
  endsAt: string;
}): OwnRow | null => {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);

  return (
    memberRows.find(
      (row) =>
        row.memberId === memberId &&
        isActiveAssignment(row) &&
        row.startsAt !== null &&
        row.endsAt !== null &&
        Date.parse(row.startsAt) < end &&
        start < Date.parse(row.endsAt),
    ) ?? null
  );
};

export const overlapError = (row: OwnRow): RequestMessage => ({
  message:
    'Overlaps a shift this person already has on {date} {startTime}–{endTime}.',
  values: {
    date: formatDayMonth(row.date),
    startTime: row.startTime ?? '',
    endTime: row.endTime ?? '',
  },
});

const isMemberActive = (
  member: Pick<ShiftMemberRow, 'isActive'> | null,
): boolean => member !== null && member.isActive;

// A manager puts an active member on a required slot that still lacks people
// and has not started. Weekly limits are the manager's call: going over the
// weekend maximum, or outside the template's allowed list (spec 13), only
// warns, and the route logs it.
export const validateScheduleAssign = ({
  template,
  date,
  memberId,
  member,
  slotRows,
  memberRows,
  settings,
  now,
}: {
  template: ScheduleTemplate;
  date: string;
  memberId: string;
  member: Pick<ShiftMemberRow, 'isActive'> | null;
  slotRows: ScheduleShiftRow[];
  memberRows: OwnRow[];
  settings: Pick<ShiftSettings, 'weekendShiftsMax'>;
  now: Date;
}): ScheduleWindowCheck => {
  if (!isMemberActive(member)) {
    return fail('This person is not an active CS Shift member.');
  }

  const dayIndexes = WEEK_DAY_INDEXES_BY_DAY_KIND[template.dayKind ?? ''] ?? [];

  if (!template.isActive || !dayIndexes.includes(getWeekdayIndex(date))) {
    return fail('{template} is not offered on {date}.', {
      template: template.code,
      date: formatDayMonth(date),
    });
  }

  if (!template.isRequired) {
    return fail('Only required shifts are assigned here.');
  }

  const instants = computeShiftInstants({
    date,
    startTime: template.startTime,
    endTime: template.endTime,
  });

  if (Date.parse(instants.startsAt) <= now.getTime()) {
    return fail('This shift has already started.');
  }

  // A seat split by a takeover, a shrink or a cancelled piece is staffed piece
  // by piece through a claim; a whole assign would overlap its live pieces.
  if (countSlotSeats(slotRows) >= template.headcount) {
    const isSplit =
      listFreedPieces(slotRows).length > 0 ||
      slotRows.some(
        (row) =>
          row.status !== 'CANCELLED' &&
          (row.memberId === null ||
            row.startTime !== template.startTime ||
            row.endTime !== template.endTime),
      );

    return isSplit
      ? fail(
          'Part of this shift is waiting for cover. Assign that piece instead.',
        )
      : fail('{template} on {date} is already taken.', {
          template: template.code,
          date: formatDayMonth(date),
        });
  }

  const overlapping = findOverlappingRow({
    memberId,
    memberRows,
    ...instants,
  });

  if (overlapping !== null) {
    return { ok: false, error: overlapError(overlapping) };
  }

  const warnings: RequestMessage[] = [];

  if (!isTemplateAllowedFor(template, memberId)) {
    warnings.push({
      message: 'This person is not on the allowed list of this shift.',
    });
  }

  const weekendIndexes = WEEK_DAY_INDEXES_BY_DAY_KIND.WEEKEND;
  let exceedsMaximum = false;

  if (weekendIndexes.includes(getWeekdayIndex(date))) {
    const weekStart = getWeekStart(date);
    const weekendCount = memberRows.filter(
      (row) =>
        row.memberId === memberId &&
        isActiveAssignment(row) &&
        row.source !== 'OT' &&
        getWeekStart(row.date) === weekStart &&
        weekendIndexes.includes(getWeekdayIndex(row.date)),
    ).length;

    exceedsMaximum = weekendCount + 1 > settings.weekendShiftsMax;

    if (exceedsMaximum) {
      warnings.push({
        message: 'More than {maximum} weekend shifts this week.',
        values: { maximum: settings.weekendShiftsMax },
      });
    }
  }

  return { ok: true, warnings, exceedsMaximum };
};
