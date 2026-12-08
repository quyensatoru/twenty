import { type RequestMessage } from '../types/request-message';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ScheduleTemplate } from './build-schedule-grid.util';
import { isRealIsoDate } from './is-real-iso-date.util';
import { readMinutesOfDay } from './read-minutes-of-day.util';
import { computeShiftInstants } from './shift-instant.util';
import {
  findOverlappingRow,
  overlapError,
} from './validate-schedule-assign.util';

type OwnRow = Parameters<typeof findOverlappingRow>[0]['memberRows'][number];

export type ScheduleOtCheck =
  | {
      ok: true;
      date: string;
      startTime: string;
      endTime: string;
      startsAt: string;
      endsAt: string;
    }
  | { ok: false; error: RequestMessage };

const fail = (message: string): ScheduleOtCheck => ({
  ok: false,
  error: { message },
});

// OT runs inside one ICT day (the OT templates are 3h windows ending by
// 24:00), is planned ahead, and may sit on an OT template or on none.
export const validateScheduleOt = ({
  memberId,
  member,
  date,
  startTime,
  endTime,
  template,
  memberRows,
  now,
}: {
  memberId: string;
  member: Pick<ShiftMemberRow, 'isActive'> | null;
  date: unknown;
  startTime: unknown;
  endTime: unknown;
  template: Pick<ScheduleTemplate, 'isActive' | 'dayKind'> | null;
  memberRows: OwnRow[];
  now: Date;
}): ScheduleOtCheck => {
  if (member === null || !member.isActive) {
    return fail('This person is not an active CS Shift member.');
  }

  if (!isRealIsoDate(date)) {
    return fail('date must be a date in the form YYYY-MM-DD.');
  }

  const startMinutes = readMinutesOfDay(startTime, { allowEndOfDay: false });
  const endMinutes = readMinutesOfDay(endTime, { allowEndOfDay: true });

  if (
    startMinutes === null ||
    endMinutes === null ||
    typeof startTime !== 'string' ||
    typeof endTime !== 'string'
  ) {
    return fail('Start and end must be times in the form HH:mm.');
  }

  if (endMinutes <= startMinutes) {
    return fail('The OT must end after it starts, on the same day.');
  }

  if (
    template !== null &&
    (!template.isActive || template.dayKind !== 'HOLIDAY_OT')
  ) {
    return fail('Pick an active OT template, or none.');
  }

  const instants = computeShiftInstants({ date, startTime, endTime });

  if (Date.parse(instants.startsAt) <= now.getTime()) {
    return fail('This window has already started.');
  }

  const overlapping = findOverlappingRow({
    memberId,
    memberRows,
    ...instants,
  });

  if (overlapping !== null) {
    return { ok: false, error: overlapError(overlapping) };
  }

  return { ok: true, date, startTime, endTime, ...instants };
};
