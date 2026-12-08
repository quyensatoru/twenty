import {
  type ScheduleHoliday,
  type ScheduleIncidents,
  type ScheduleMemberHours,
  type ScheduleOnDutyEntry,
} from '../types/schedule-overview';
import { type ScheduleShiftRow } from '../types/schedule-shift-row';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ShiftWeekSubmissionRow } from '../types/shift-week-submission-row';
import { type SpecialDayRow } from '../types/special-day-row';
import { isActiveAssignment, readRowMinutes } from './registration-rows.util';
import { resolveRateMultiplier } from './resolve-rate-multiplier.util';
import { minutesBetween } from './shift-instant.util';

type MemberNames = ReadonlyMap<string, string | null>;

type CountedMember = Pick<
  ShiftMemberRow,
  'memberId' | 'memberRole' | 'isActive'
>;

// "Sự cố chấm công": late check-ins, forgotten check-outs and no-shows.
export const countAttendanceIncidents = (
  rows: Pick<ScheduleShiftRow, 'status' | 'memberId' | 'checkInLateMinutes'>[],
): ScheduleIncidents => {
  let late = 0;
  let forgotCheckOut = 0;
  let absent = 0;

  for (const row of rows) {
    if (row.memberId === null || !isActiveAssignment(row)) {
      continue;
    }

    if ((row.checkInLateMinutes ?? 0) > 0) {
      late += 1;
    }

    if (row.status === 'AUTO_CLOSED') {
      forgotCheckOut += 1;
    }

    if (row.status === 'ABSENT') {
      absent += 1;
    }
  }

  return {
    total: late + forgotCheckOut + absent,
    late,
    forgotCheckOut,
    absent,
  };
};

const toOnDutyEntry = (
  row: ScheduleShiftRow,
  now: Date,
  memberNameById: MemberNames,
): ScheduleOnDutyEntry => {
  const isCheckedIn = row.status === 'IN_PROGRESS';

  return {
    shiftId: row.id,
    memberId: row.memberId,
    memberName:
      row.memberId === null ? null : (memberNameById.get(row.memberId) ?? null),
    templateName: row.templateName ?? row.templateCode,
    startTime: row.startTime,
    endTime: row.endTime,
    startsAt: row.startsAt,
    checkInAt: row.checkInAt,
    lateMinutes: isCheckedIn
      ? (row.checkInLateMinutes ?? 0) > 0
        ? row.checkInLateMinutes
        : null
      : row.startsAt === null
        ? null
        : Math.max(0, minutesBetween(row.startsAt, now.toISOString())),
    isCheckedIn,
  };
};

// Everyone checked in now, and everyone whose segment is running without them.
export const listOnDuty = (
  rows: ScheduleShiftRow[],
  now: Date,
  memberNameById: MemberNames,
): ScheduleOnDutyEntry[] =>
  rows
    .filter(
      (row) =>
        row.memberId !== null &&
        (row.status === 'IN_PROGRESS' ||
          (row.status === 'UPCOMING' &&
            row.startsAt !== null &&
            row.endsAt !== null &&
            Date.parse(row.startsAt) <= now.getTime() &&
            now.getTime() < Date.parse(row.endsAt))),
    )
    .sort(
      (left, right) =>
        (left.startsAt ?? '').localeCompare(right.startsAt ?? '') ||
        left.id.localeCompare(right.id),
    )
    .map((row) => toOnDutyEntry(row, now, memberNameById));

export const findNextShift = (
  rows: ScheduleShiftRow[],
  now: Date,
  memberNameById: MemberNames,
): ScheduleOnDutyEntry | null => {
  const next = rows
    .filter(
      (row) =>
        row.memberId !== null &&
        row.status === 'UPCOMING' &&
        row.startsAt !== null &&
        Date.parse(row.startsAt) > now.getTime(),
    )
    .sort((left, right) =>
      (left.startsAt ?? '').localeCompare(right.startsAt ?? ''),
    )[0];

  return next === undefined ? null : toOnDutyEntry(next, now, memberNameById);
};

// Everyone starting with the next shift: the evening slot holds two CS.
export const listNextShifts = (
  rows: ScheduleShiftRow[],
  now: Date,
  memberNameById: MemberNames,
): ScheduleOnDutyEntry[] => {
  const next = findNextShift(rows, now, memberNameById);

  return next === null
    ? []
    : rows
        .filter(
          (row) =>
            row.memberId !== null &&
            row.status === 'UPCOMING' &&
            row.startsAt !== null &&
            next.startsAt !== null &&
            Date.parse(row.startsAt) === Date.parse(next.startsAt),
        )
        .sort((left, right) => left.id.localeCompare(right.id))
        .map((row) => toOnDutyEntry(row, now, memberNameById));
};

// Hours registered for the week, OT left out as on the registration screen.
// Every active CS is listed, also at 0h; anyone else only with hours.
export const summarizeMemberHours = ({
  members,
  rows,
  memberNameById,
}: {
  members: CountedMember[];
  rows: ScheduleShiftRow[];
  memberNameById: MemberNames;
}): ScheduleMemberHours[] => {
  const minutesByMemberId = new Map<string, number>();

  for (const member of members) {
    if (
      member.isActive &&
      member.memberRole === 'CS' &&
      member.memberId !== null
    ) {
      minutesByMemberId.set(member.memberId, 0);
    }
  }

  for (const row of rows) {
    if (
      row.memberId === null ||
      !isActiveAssignment(row) ||
      row.source === 'OT'
    ) {
      continue;
    }

    minutesByMemberId.set(
      row.memberId,
      (minutesByMemberId.get(row.memberId) ?? 0) + readRowMinutes(row),
    );
  }

  return [...minutesByMemberId.entries()]
    .map(([memberId, minutes]) => ({
      memberId,
      memberName: memberNameById.get(memberId) ?? null,
      minutes,
    }))
    .sort(
      (left, right) =>
        right.minutes - left.minutes ||
        (left.memberName ?? '').localeCompare(right.memberName ?? ''),
    );
};

// Edge 9: a CS with fixed shifts who has not submitted is still listed.
export const listNotSubmittedMemberIds = ({
  members,
  submissions,
  weekStart,
}: {
  members: CountedMember[];
  submissions: Pick<ShiftWeekSubmissionRow, 'weekStart' | 'memberId'>[];
  weekStart: string;
}): { memberIds: string[]; memberCount: number } => {
  const submittedMemberIds = new Set(
    submissions.flatMap((submission) =>
      submission.weekStart === weekStart && submission.memberId !== null
        ? [submission.memberId]
        : [],
    ),
  );
  const csMemberIds = [
    ...new Set(
      members.flatMap((member) =>
        member.isActive &&
        member.memberRole === 'CS' &&
        member.memberId !== null
          ? [member.memberId]
          : [],
      ),
    ),
  ];

  return {
    memberIds: csMemberIds.filter(
      (memberId) => !submittedMemberIds.has(memberId),
    ),
    memberCount: csMemberIds.length,
  };
};

// Edge 8: the multiplier each holiday of the range shows in its column head.
export const listHolidaysInRange = (
  dates: string[],
  specialDays: Pick<
    SpecialDayRow,
    'name' | 'kind' | 'month' | 'day' | 'date' | 'multiplier'
  >[],
): ScheduleHoliday[] =>
  dates.flatMap((date) => {
    const multiplier = resolveRateMultiplier(specialDays, date);

    if (multiplier <= 1) {
      return [];
    }

    const name =
      specialDays.find(
        (specialDay) =>
          specialDay.multiplier === multiplier &&
          resolveRateMultiplier([specialDay], date) === multiplier,
      )?.name ?? '';

    return [{ date, name, multiplier }];
  });
