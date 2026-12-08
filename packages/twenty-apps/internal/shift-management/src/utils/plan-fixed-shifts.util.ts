import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { type SpecialDayRow } from '../types/special-day-row';
import { resolveRateMultiplier } from './resolve-rate-multiplier.util';
import { addDaysToIsoDate } from './shift-calendar.util';
import { computeShiftInstants } from './shift-instant.util';
import { getWeekStart } from './shift-week-window.util';

export type ShiftDraft = {
  name: string;
  date: string;
  memberId: string;
  shiftTemplateId: string;
  templateCode: string;
  templateName: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  status: 'UPCOMING';
  source: 'FIXED';
  rateMultiplier: number | null;
  // Unique per template, day and member: a second insert of the row fails.
  generationKey: string;
};

type PlannableTemplate = Pick<
  ShiftTemplateRow,
  | 'id'
  | 'name'
  | 'code'
  | 'startTime'
  | 'endTime'
  | 'dayKind'
  | 'isActive'
  | 'fixedMemberIds'
> &
  Partial<Pick<ShiftTemplateRow, 'headcount'>>;

type ExistingShift = Pick<
  ShiftRow,
  'shiftTemplateId' | 'date' | 'memberId' | 'source'
> &
  Partial<Pick<ShiftRow, 'status' | 'originShiftId'>>;

type HolidayForRate = Pick<
  SpecialDayRow,
  'kind' | 'month' | 'day' | 'date' | 'multiplier'
>;

const buildDayKey = (shiftTemplateId: string, date: string): string =>
  `${shiftTemplateId}|${date}`;

const buildMemberKey = (
  shiftTemplateId: string,
  date: string,
  memberId: string,
): string => `${buildDayKey(shiftTemplateId, date)}|${memberId}`;

// Rows are keyed by template id, never by code: the two night templates share
// TC-TT-D. `templates[].fixedMemberIds` must already be the active members.
// `existing` is every row of the week whatever its status or holder: a FIXED
// row freed to UNFILLED (leave, departure) or swapped to a non-fixed member
// still occupies its fixed slot, so a day is topped up only while its FIXED
// rows number fewer than the fixed members. A live manager assign made before
// the week was generated holds a seat too, so the day never ends up with more
// holders than the headcount; other sources never displace a fixed member.
export const planFixedShifts = ({
  weekStart,
  templates,
  existing,
  holidays,
}: {
  weekStart: string;
  templates: PlannableTemplate[];
  existing: ExistingShift[];
  holidays: HolidayForRate[];
}): ShiftDraft[] => {
  if (getWeekStart(weekStart) !== weekStart) {
    throw new Error(`weekStart must be a Monday, got ${weekStart}`);
  }

  const ownRowKeys = new Set<string>();
  const fixedRowCounts = new Map<string, number>();
  const managerHolderCounts = new Map<string, number>();

  for (const row of existing) {
    const { shiftTemplateId, date, memberId, source } = row;

    if (shiftTemplateId === null) {
      continue;
    }

    if (memberId !== null) {
      ownRowKeys.add(buildMemberKey(shiftTemplateId, date, memberId));
    }

    if (source === 'FIXED') {
      const dayKey = buildDayKey(shiftTemplateId, date);

      fixedRowCounts.set(dayKey, (fixedRowCounts.get(dayKey) ?? 0) + 1);
    } else if (
      source === 'MANAGER' &&
      memberId !== null &&
      row.status !== 'CANCELLED' &&
      (row.originShiftId ?? null) === null
    ) {
      const dayKey = buildDayKey(shiftTemplateId, date);

      managerHolderCounts.set(
        dayKey,
        (managerHolderCounts.get(dayKey) ?? 0) + 1,
      );
    }
  }

  const drafts: ShiftDraft[] = [];

  for (const dayIndex of WEEK_DAY_INDEXES_BY_DAY_KIND.WEEKDAY) {
    const date = addDaysToIsoDate(weekStart, dayIndex);
    const holidayMultiplier = resolveRateMultiplier(holidays, date);

    for (const template of templates) {
      if (!template.isActive || template.dayKind !== 'WEEKDAY') {
        continue;
      }

      const fixedMemberIds = [...new Set(template.fixedMemberIds ?? [])];
      const dayKey = buildDayKey(template.id, date);
      let fixedRowCount = fixedRowCounts.get(dayKey) ?? 0;
      const seatCount = Math.max(
        template.headcount ?? 0,
        fixedMemberIds.length,
      );
      const fixedRowLimit = Math.min(
        fixedMemberIds.length,
        seatCount - (managerHolderCounts.get(dayKey) ?? 0),
      );

      for (const memberId of fixedMemberIds) {
        if (fixedRowCount >= fixedRowLimit) {
          break;
        }

        if (ownRowKeys.has(buildMemberKey(template.id, date, memberId))) {
          continue;
        }

        fixedRowCount += 1;
        drafts.push({
          name: `${template.code} ${date}`,
          date,
          memberId,
          shiftTemplateId: template.id,
          templateCode: template.code,
          templateName: template.name,
          startTime: template.startTime,
          endTime: template.endTime,
          ...computeShiftInstants({
            date,
            startTime: template.startTime,
            endTime: template.endTime,
          }),
          status: 'UPCOMING',
          source: 'FIXED',
          rateMultiplier: holidayMultiplier > 1 ? holidayMultiplier : null,
          generationKey: buildMemberKey(template.id, date, memberId),
        });
      }
    }
  }

  return drafts;
};
