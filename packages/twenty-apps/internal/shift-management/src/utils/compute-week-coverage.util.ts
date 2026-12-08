import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { addDaysToIsoDate } from './shift-calendar.util';
import { computeShiftInstants } from './shift-instant.util';

type CoverageTemplate = Pick<
  ShiftTemplateRow,
  | 'id'
  | 'startTime'
  | 'endTime'
  | 'dayKind'
  | 'isActive'
  | 'isRequired'
  | 'headcount'
>;

type CoverageShift = Pick<
  ShiftRow,
  'shiftTemplateId' | 'date' | 'memberId' | 'status' | 'startsAt' | 'endsAt'
>;

// One headcount unit of one template on one day.
export type SlotRef = {
  shiftTemplateId: string;
  date: string;
  unitIndex: number;
};

export type CoverageCell = {
  shiftTemplateId: string;
  date: string;
  startsAt: string;
  endsAt: string;
  isRequired: boolean;
  headcount: number;
  filledUnits: number;
  memberIds: string[];
  status: 'FILLED' | 'PARTIAL' | 'EMPTY';
  // Nobody can claim or be assigned a slot once it has started.
  isUpcoming: boolean;
};

export type WeekCoverage = {
  requiredSlots: number;
  filledSlots: number;
  emptySlots: SlotRef[];
  cells: CoverageCell[];
};

type MemberInterval = { memberId: string; start: number; end: number };

// An absent member did not staff the slot, so ABSENT does not cover.
const NON_COVERING_STATUSES = ['CANCELLED', 'OPEN', 'UNFILLED', 'ABSENT'];

const buildSlotKey = (shiftTemplateId: string, date: string): string =>
  `${shiftTemplateId}|${date}`;

const groupCoveringIntervals = (
  shifts: CoverageShift[],
): Map<string, MemberInterval[]> => {
  const intervalsBySlot = new Map<string, MemberInterval[]>();

  for (const shift of shifts) {
    if (
      shift.shiftTemplateId === null ||
      shift.memberId === null ||
      shift.startsAt === null ||
      shift.endsAt === null ||
      NON_COVERING_STATUSES.includes(shift.status)
    ) {
      continue;
    }

    const key = buildSlotKey(shift.shiftTemplateId, shift.date);

    intervalsBySlot.set(key, [
      ...(intervalsBySlot.get(key) ?? []),
      {
        memberId: shift.memberId,
        start: Date.parse(shift.startsAt),
        end: Date.parse(shift.endsAt),
      },
    ]);
  }

  return intervalsBySlot;
};

// How many distinct members stand on the slot at its thinnest moment. With
// headcount N, unit k is filled exactly when that depth is at least k + 1.
const findMinimumCoverageDepth = ({
  windowStart,
  windowEnd,
  intervals,
}: {
  windowStart: number;
  windowEnd: number;
  intervals: MemberInterval[];
}): number => {
  const clippedIntervals = intervals
    .map(({ memberId, start, end }) => ({
      memberId,
      start: Math.max(start, windowStart),
      end: Math.min(end, windowEnd),
    }))
    .filter(({ start, end }) => start < end);
  const boundaries = [
    ...new Set([
      windowStart,
      windowEnd,
      ...clippedIntervals.flatMap(({ start, end }) => [start, end]),
    ]),
  ].sort((first, second) => first - second);

  let minimumDepth = Number.POSITIVE_INFINITY;

  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const from = boundaries[index];
    const to = boundaries[index + 1];
    const coveringMembers = new Set(
      clippedIntervals
        .filter(({ start, end }) => start <= from && end >= to)
        .map(({ memberId }) => memberId),
    );

    minimumDepth = Math.min(minimumDepth, coveringMembers.size);
  }

  return Number.isFinite(minimumDepth) ? minimumDepth : 0;
};

export const computeWeekCoverage = ({
  weekStart,
  templates,
  shifts,
  now,
}: {
  weekStart: string;
  templates: CoverageTemplate[];
  shifts: CoverageShift[];
  now: Date;
}): WeekCoverage => {
  const intervalsBySlot = groupCoveringIntervals(shifts);
  const cells: CoverageCell[] = [];

  for (const template of templates) {
    const dayIndexes = WEEK_DAY_INDEXES_BY_DAY_KIND[template.dayKind ?? ''];

    if (!template.isActive || dayIndexes === undefined) {
      continue;
    }

    for (const dayIndex of dayIndexes) {
      const date = addDaysToIsoDate(weekStart, dayIndex);
      const { startsAt, endsAt } = computeShiftInstants({
        date,
        startTime: template.startTime,
        endTime: template.endTime,
      });
      const intervals =
        intervalsBySlot.get(buildSlotKey(template.id, date)) ?? [];
      const filledUnits = Math.min(
        template.headcount,
        findMinimumCoverageDepth({
          windowStart: Date.parse(startsAt),
          windowEnd: Date.parse(endsAt),
          intervals,
        }),
      );
      const memberIds = [...new Set(intervals.map(({ memberId }) => memberId))];

      cells.push({
        shiftTemplateId: template.id,
        date,
        startsAt,
        endsAt,
        isRequired: template.isRequired,
        headcount: template.headcount,
        filledUnits,
        memberIds,
        status:
          filledUnits >= template.headcount
            ? 'FILLED'
            : memberIds.length > 0
              ? 'PARTIAL'
              : 'EMPTY',
        isUpcoming: Date.parse(startsAt) > now.getTime(),
      });
    }
  }

  // Stable: cells that start together keep the order the templates came in.
  cells.sort(
    (first, second) =>
      first.date.localeCompare(second.date) ||
      first.startsAt.localeCompare(second.startsAt),
  );

  const requiredCells = cells.filter((cell) => cell.isRequired);
  const emptySlots = requiredCells.flatMap((cell) =>
    Array.from(
      { length: cell.headcount - cell.filledUnits },
      (_unused, offset): SlotRef => ({
        shiftTemplateId: cell.shiftTemplateId,
        date: cell.date,
        unitIndex: cell.filledUnits + offset,
      }),
    ),
  );

  return {
    requiredSlots: requiredCells.reduce(
      (total, cell) => total + cell.headcount,
      0,
    ),
    filledSlots: requiredCells.reduce(
      (total, cell) => total + cell.filledUnits,
      0,
    ),
    emptySlots,
    cells,
  };
};
