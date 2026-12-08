import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import { type RegistrationShiftRow } from '../types/registration-shift-row';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { type WeekCoverage } from './compute-week-coverage.util';
import { isActiveAssignment, readRowMinutes } from './registration-rows.util';

const MINUTES_PER_HOUR = 60;
const SLOW_LEVELS = ['SLOW', 'VERY_SLOW'];

export type EmptySlotSummary = {
  date: string;
  templateLabel: string;
  missingCount: number;
};

// Required slots that still lack people and have not started yet: what the
// team can still pick up.
export const listUpcomingEmptySlots = ({
  coverage,
  templates,
}: {
  coverage: WeekCoverage;
  templates: Pick<ShiftTemplateRow, 'id' | 'name' | 'startTime' | 'endTime'>[];
}): EmptySlotSummary[] => {
  const templateById = new Map(
    templates.map((template) => [template.id, template]),
  );

  return coverage.cells.flatMap((cell) => {
    const template = templateById.get(cell.shiftTemplateId);
    const missingCount = cell.headcount - cell.filledUnits;

    return cell.isRequired && cell.isUpcoming && missingCount > 0
      ? [
          {
            date: cell.date,
            templateLabel:
              template === undefined
                ? ''
                : `${template.name} ${template.startTime}–${template.endTime}`,
            missingCount,
          },
        ]
      : [];
  });
};

// Active CS members whose week, OT left out as on the registration screen,
// stays under `minWeeklyHours`.
export const listMembersUnderMinimum = ({
  members,
  rows,
  minWeeklyHours,
}: {
  members: Pick<ShiftMemberRow, 'memberId' | 'memberRole' | 'isActive'>[];
  rows: RegistrationShiftRow[];
  minWeeklyHours: number;
}): { memberId: string; minutes: number }[] => {
  const minutesByMemberId = new Map<string, number>();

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

  return members.flatMap((member) => {
    if (
      !member.isActive ||
      member.memberRole !== 'CS' ||
      member.memberId === null
    ) {
      return [];
    }

    const minutes = minutesByMemberId.get(member.memberId) ?? 0;

    return minutes < minWeeklyHours * MINUTES_PER_HOUR
      ? [{ memberId: member.memberId, minutes }]
      : [];
  });
};

// Per member, as the monthly timesheet counts them: a wait a manager ignored
// counts for nobody.
export const countSlowRepliesByMember = (
  waits: CrispResponseWaitRow[],
): { memberId: string; slowCount: number; verySlowCount: number }[] => {
  const countsByMemberId = new Map<
    string,
    { slowCount: number; verySlowCount: number }
  >();

  for (const wait of waits) {
    if (
      !SLOW_LEVELS.includes(wait.level) ||
      wait.ignoredAt !== null ||
      wait.ignoredById !== null
    ) {
      continue;
    }

    for (const memberId of new Set(wait.memberIds ?? [])) {
      const counts = countsByMemberId.get(memberId) ?? {
        slowCount: 0,
        verySlowCount: 0,
      };

      if (wait.level === 'SLOW') {
        counts.slowCount += 1;
      } else {
        counts.verySlowCount += 1;
      }

      countsByMemberId.set(memberId, counts);
    }
  }

  return [...countsByMemberId.entries()]
    .map(([memberId, counts]) => ({ memberId, ...counts }))
    .sort(
      (left, right) =>
        right.verySlowCount - left.verySlowCount ||
        right.slowCount - left.slowCount,
    );
};
