import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import {
  type ScheduleCancelTrail,
  type ScheduleItem,
  type ScheduleItemState,
  type ScheduleMonthDay,
  type ScheduleTable,
  type ScheduleTableRow,
} from '../types/schedule-overview';
import { type ScheduleShiftRow } from '../types/schedule-shift-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import {
  type CoverageCell,
  computeWeekCoverage,
} from './compute-week-coverage.util';
import {
  isVariableLengthTemplate,
  readRowMinutes,
} from './registration-rows.util';
import { addDaysToIsoDate } from './shift-calendar.util';
import { minutesBetween } from './shift-instant.util';
import { countSlotSeats, listFreedPieces } from './slot-seats.util';

export type ScheduleTemplate = Pick<
  ShiftTemplateRow,
  | 'id'
  | 'name'
  | 'code'
  | 'startTime'
  | 'endTime'
  | 'dayKind'
  | 'isActive'
  | 'isRequired'
  | 'headcount'
  | 'minHours'
  | 'maxHours'
  | 'allowedMemberIds'
>;

type MemberNames = ReadonlyMap<string, string | null>;

const OPEN_STATUSES = ['OPEN', 'UNFILLED'];
const OTHER_ROW_KEY = 'other';

export const deriveScheduleItemState = (
  row: Pick<
    ScheduleShiftRow,
    'status' | 'memberId' | 'startsAt' | 'checkInLateMinutes' | 'needsCover'
  >,
  now: Date,
): ScheduleItemState => {
  if (row.memberId === null || OPEN_STATUSES.includes(row.status)) {
    return 'OPEN';
  }

  switch (row.status) {
    case 'COMPLETED':
      return (row.checkInLateMinutes ?? 0) > 0 ? 'LATE' : 'ON_TIME';
    case 'IN_PROGRESS':
      return 'ON_DUTY';
    case 'AUTO_CLOSED':
      return 'FORGOT_CHECK_OUT';
    case 'ABSENT':
      return 'ABSENT';
    default:
      if (row.needsCover) {
        return 'NEEDS_COVER';
      }

      return row.startsAt !== null && Date.parse(row.startsAt) <= now.getTime()
        ? 'NOT_CHECKED_IN'
        : 'UPCOMING';
  }
};

// Late minutes of a punch already stored, or, for someone not in yet, how
// long the segment has been running.
const readLateMinutes = (
  row: ScheduleShiftRow,
  state: ScheduleItemState,
  now: Date,
): number | null => {
  if (state === 'NOT_CHECKED_IN' && row.startsAt !== null) {
    return Math.max(0, minutesBetween(row.startsAt, now.toISOString()));
  }

  return (row.checkInLateMinutes ?? 0) > 0 ? row.checkInLateMinutes : null;
};

const toScheduleItem = ({
  row,
  template,
  now,
  memberNameById,
}: {
  row: ScheduleShiftRow;
  template: ScheduleTemplate | null;
  now: Date;
  memberNameById: MemberNames;
}): ScheduleItem => {
  const state = deriveScheduleItemState(row, now);

  return {
    key: row.id,
    state,
    shiftId: row.id,
    memberId: row.memberId,
    memberName:
      row.memberId === null ? null : (memberNameById.get(row.memberId) ?? null),
    minutes: readRowMinutes(row),
    startTime: row.startTime,
    endTime: row.endTime,
    isPartial:
      template !== null &&
      !isVariableLengthTemplate(template) &&
      (row.startTime !== template.startTime ||
        row.endTime !== template.endTime),
    checkInAt: row.checkInAt,
    checkOutAt: row.checkOutAt,
    lateMinutes: readLateMinutes(row, state, now),
    missingCount: 0,
    cancelTrail: null,
    source: row.source,
  };
};

const byStart = (left: ScheduleShiftRow, right: ScheduleShiftRow): number =>
  (left.startsAt ?? '').localeCompare(right.startsAt ?? '') ||
  left.id.localeCompare(right.id);

const buildEmptyItem = ({
  cell,
  template,
  missingCount,
  cancelTrail,
  piece = null,
}: {
  cell: CoverageCell;
  template: ScheduleTemplate;
  missingCount: number;
  cancelTrail: ScheduleCancelTrail | null;
  piece?: { key: string; startTime: string; endTime: string } | null;
}): ScheduleItem => ({
  key:
    piece?.key ??
    `${template.id}|${cell.date}|${template.isRequired ? 'empty' : 'optional'}`,
  state: template.isRequired ? 'EMPTY' : 'OPTIONAL',
  shiftId: null,
  memberId: null,
  memberName: null,
  minutes: 0,
  startTime: piece?.startTime ?? template.startTime,
  endTime: piece?.endTime ?? template.endTime,
  isPartial:
    piece !== null &&
    (piece.startTime !== template.startTime ||
      piece.endTime !== template.endTime),
  checkInAt: null,
  checkOutAt: null,
  lateMinutes: null,
  missingCount,
  cancelTrail,
  source: null,
});

const readCancelTrail = (
  row: ScheduleShiftRow,
  memberNameById: MemberNames,
): ScheduleCancelTrail | null =>
  row.cancelledAt === null || row.cancelledViaRequest
    ? null
    : {
        memberName:
          row.memberId === null
            ? null
            : (memberNameById.get(row.memberId) ?? null),
        cancelledAt: row.cancelledAt,
      };

// One cell: who holds the slot, its open pieces, the hours a cancel or shrink
// freed (with who freed them), then whole seats nobody accounts for.
const buildSlotItems = ({
  cell,
  template,
  slotRows,
  now,
  memberNameById,
}: {
  cell: CoverageCell;
  template: ScheduleTemplate;
  slotRows: ScheduleShiftRow[];
  now: Date;
  memberNameById: MemberNames;
}): ScheduleItem[] => {
  const items = slotRows
    .filter((row) => row.status !== 'CANCELLED')
    .sort(byStart)
    .map((row) => toScheduleItem({ row, template, now, memberNameById }));

  if (!template.isRequired) {
    return items.length === 0
      ? [buildEmptyItem({ cell, template, missingCount: 0, cancelTrail: null })]
      : items;
  }

  const freedItems = listFreedPieces(slotRows).map((piece) =>
    buildEmptyItem({
      cell,
      template,
      missingCount: 1,
      cancelTrail: readCancelTrail(piece.row, memberNameById),
      piece: {
        key: `${piece.row.id}|freed|${piece.startTime}`,
        startTime: piece.startTime,
        endTime: piece.endTime,
      },
    }),
  );
  const missingCount = Math.max(0, cell.headcount - countSlotSeats(slotRows));

  return [
    ...items,
    ...freedItems,
    ...(missingCount > 0
      ? [buildEmptyItem({ cell, template, missingCount, cancelTrail: null })]
      : []),
  ];
};

const compareTemplates = (
  left: ScheduleTemplate,
  right: ScheduleTemplate,
): number =>
  left.startTime.localeCompare(right.startTime) ||
  Number(right.isRequired) - Number(left.isRequired) ||
  left.code.localeCompare(right.code);

const groupRowsBySlot = (
  rows: ScheduleShiftRow[],
): Map<string, ScheduleShiftRow[]> => {
  const rowsBySlot = new Map<string, ScheduleShiftRow[]>();

  for (const row of rows) {
    if (row.shiftTemplateId === null) {
      continue;
    }

    const key = `${row.shiftTemplateId}|${row.date}`;

    rowsBySlot.set(key, [...(rowsBySlot.get(key) ?? []), row]);
  }

  return rowsBySlot;
};

const buildTable = ({
  dayKind,
  weekStart,
  templates,
  rows,
  cells,
  now,
  memberNameById,
  isManager,
}: {
  dayKind: 'WEEKDAY' | 'WEEKEND';
  weekStart: string;
  templates: ScheduleTemplate[];
  rows: ScheduleShiftRow[];
  cells: CoverageCell[];
  now: Date;
  memberNameById: MemberNames;
  isManager: boolean;
}): ScheduleTable => {
  const dates = WEEK_DAY_INDEXES_BY_DAY_KIND[dayKind].map((index) =>
    addDaysToIsoDate(weekStart, index),
  );
  const tableTemplates = templates
    .filter((template) => template.isActive && template.dayKind === dayKind)
    .sort(compareTemplates);
  const tableTemplateIds = new Set(tableTemplates.map(({ id }) => id));
  const cellBySlot = new Map(
    cells.map((cell) => [`${cell.shiftTemplateId}|${cell.date}`, cell]),
  );
  const rowsBySlot = groupRowsBySlot(rows);

  const tableRows: ScheduleTableRow[] = tableTemplates.map((template) => ({
    key: template.id,
    templateId: template.id,
    name: template.name,
    code: template.code,
    startTime: template.startTime,
    endTime: template.endTime,
    headcount: template.headcount,
    isRequired: template.isRequired,
    minHours: template.minHours,
    maxHours: template.maxHours,
    allowedMemberNames: isManager
      ? (template.allowedMemberIds ?? []).flatMap((memberId) => {
          const name = memberNameById.get(memberId);

          return name === undefined || name === null ? [] : [name];
        })
      : [],
    cells: dates.map((date) => {
      const cell = cellBySlot.get(`${template.id}|${date}`);

      return {
        date,
        items:
          cell === undefined
            ? []
            : buildSlotItems({
                cell,
                template,
                slotRows: rowsBySlot.get(`${template.id}|${date}`) ?? [],
                now,
                memberNameById,
              }),
      };
    }),
  }));

  // OT and rows on retired templates still happened; they get a row of their own.
  const otherCells = dates.map((date) => ({
    date,
    items: rows
      .filter(
        (row) =>
          row.date === date &&
          row.status !== 'CANCELLED' &&
          (row.shiftTemplateId === null ||
            !tableTemplateIds.has(row.shiftTemplateId)) &&
          !isOnOtherDayKindTemplate(row, templates, dayKind),
      )
      .sort(byStart)
      .map((row) =>
        toScheduleItem({ row, template: null, now, memberNameById }),
      ),
  }));

  if (otherCells.some((cell) => cell.items.length > 0)) {
    tableRows.push({
      key: OTHER_ROW_KEY,
      templateId: null,
      name: 'OT',
      code: null,
      startTime: null,
      endTime: null,
      headcount: 0,
      isRequired: false,
      minHours: null,
      maxHours: null,
      allowedMemberNames: [],
      cells: otherCells,
    });
  }

  return { dates, rows: tableRows };
};

// A row on the other table's active template belongs to that table.
const isOnOtherDayKindTemplate = (
  row: ScheduleShiftRow,
  templates: ScheduleTemplate[],
  dayKind: 'WEEKDAY' | 'WEEKEND',
): boolean =>
  templates.some(
    (template) =>
      template.id === row.shiftTemplateId &&
      template.isActive &&
      (template.dayKind === 'WEEKDAY' || template.dayKind === 'WEEKEND') &&
      template.dayKind !== dayKind,
  );

export const buildScheduleTables = ({
  weekStart,
  templates,
  rows,
  now,
  memberNameById,
  isManager,
}: {
  weekStart: string;
  templates: ScheduleTemplate[];
  rows: ScheduleShiftRow[];
  now: Date;
  memberNameById: MemberNames;
  isManager: boolean;
}): { weekday: ScheduleTable; weekend: ScheduleTable } => {
  const { cells } = computeWeekCoverage({
    weekStart,
    templates,
    shifts: rows,
    now,
  });
  const input = {
    weekStart,
    templates,
    rows,
    cells,
    now,
    memberNameById,
    isManager,
  };

  return {
    weekday: buildTable({ ...input, dayKind: 'WEEKDAY' }),
    weekend: buildTable({ ...input, dayKind: 'WEEKEND' }),
  };
};

// The month view: per day, the segments held and the required slots filled.
export const buildScheduleMonthDays = ({
  dates,
  cells,
  rows,
  templates,
  now,
  memberNameById,
}: {
  dates: string[];
  cells: CoverageCell[];
  rows: ScheduleShiftRow[];
  templates: ScheduleTemplate[];
  now: Date;
  memberNameById: MemberNames;
}): ScheduleMonthDay[] => {
  const templateById = new Map(
    templates.map((template) => [template.id, template]),
  );

  return dates.map((date) => {
    const requiredCells = cells.filter(
      (cell) => cell.date === date && cell.isRequired,
    );

    return {
      date,
      requiredSlots: requiredCells.reduce(
        (total, cell) => total + cell.headcount,
        0,
      ),
      filledSlots: requiredCells.reduce(
        (total, cell) => total + cell.filledUnits,
        0,
      ),
      items: rows
        .filter((row) => row.date === date && row.status !== 'CANCELLED')
        .sort(byStart)
        .map((row) =>
          toScheduleItem({
            row,
            template:
              row.shiftTemplateId === null
                ? null
                : (templateById.get(row.shiftTemplateId) ?? null),
            now,
            memberNameById,
          }),
        ),
    };
  });
};
