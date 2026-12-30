import {
  type RegistrationOverview,
  type RegistrationOverviewRow,
  type RegistrationOverviewTemplate,
} from '../../../../types/registration-overview';
import {
  buildRowSlotKey,
  buildSlotKey,
  isVariableLengthTemplate,
  readRowMinutes,
} from '../../../../utils/registration-rows.util';
import {
  roleMeetsAccessLevel,
  type ShiftRole,
} from '../../../../utils/resolve-shift-role.util';
import { addDaysToIsoDate } from '../../../../utils/shift-calendar.util';
import { computeShiftInstants } from '../../../../utils/shift-instant.util';
import { hasWeekStarted } from '../../../../utils/shift-week-window.util';
import {
  readSavedRowsByKey,
  readTemplateMinutes,
  type RegistrationPicks,
} from './registration-picks.util';

const MINUTES_PER_HOUR = 60;
const WEEKDAY_COUNT = 5;
const SATURDAY_OFFSET = 5;
const SUNDAY_OFFSET = 6;

// MINE: the member holds or picked it. DROPPED: saved, but the form leaves it
// out. TAKEN: every seat is held by others. OPEN: a seat the member may take.
// CLOSED: a free seat that cannot be taken now (past, or in a started week).
export type RegistrationCellStatus =
  | 'MINE'
  | 'DROPPED'
  | 'TAKEN'
  | 'OPEN'
  | 'CLOSED';

export type RegistrationCellHolder = {
  memberId: string | null;
  name: string | null;
  hours: number;
};

export type RegistrationHourOption = { hours: number; isEnabled: boolean };

export type RegistrationCell = {
  key: string;
  templateId: string;
  date: string;
  status: RegistrationCellStatus;
  holders: RegistrationCellHolder[];
  // Seats nobody else holds; the member's own pick still sits in one of them.
  freeSeats: number;
  hours: number;
  isRequired: boolean;
  canRemove: boolean;
  canRestore: boolean;
  canAdd: boolean;
  // Variable-length templates only: the hours the member may switch to.
  hourOptions: RegistrationHourOption[];
};

export type RegistrationGridRow = {
  template: RegistrationOverviewTemplate;
  cells: RegistrationCell[];
};

type GridContext = {
  overview: RegistrationOverview;
  picks: RegistrationPicks;
  savedRowsByKey: Map<string, RegistrationOverviewRow>;
  canAddNow: boolean;
  now: Date;
};

// A CS may add or grow only until the week starts; a manager is not bound by it.
export const isRegistrationOpen = ({
  overview,
  role,
  now,
}: {
  overview: Pick<RegistrationOverview, 'isEditable' | 'weekStart'>;
  role: ShiftRole;
  now: Date;
}): boolean =>
  overview.isEditable &&
  (roleMeetsAccessLevel(role, 'MANAGE') ||
    !hasWeekStarted(overview.weekStart, now));

const listHourOptions = ({
  template,
  savedRow,
  canAddNow,
}: {
  template: RegistrationOverviewTemplate;
  savedRow: RegistrationOverviewRow | undefined;
  canAddNow: boolean;
}): RegistrationHourOption[] => {
  if (!isVariableLengthTemplate(template)) {
    return [];
  }

  const minimumHours = template.minHours ?? 0;
  const maximumHours = template.maxHours ?? 0;
  const savedHours =
    savedRow === undefined ? null : readRowMinutes(savedRow) / MINUTES_PER_HOUR;

  return Array.from(
    { length: Math.max(0, maximumHours - minimumHours + 1) },
    (_unused, index) => {
      const hours = minimumHours + index;

      if (savedHours === null) {
        return { hours, isEnabled: canAddNow };
      }

      // A saved row that has started cannot change; in a started week
      // it may only shrink. A piece taken over from someone is drop-only.
      if (savedRow !== undefined && savedRow.originShiftId !== null) {
        return { hours, isEnabled: hours === savedHours };
      }

      return {
        hours,
        isEnabled:
          savedRow?.canCancel === true && (canAddNow || hours <= savedHours),
      };
    },
  );
};

const buildCell = (
  template: RegistrationOverviewTemplate,
  date: string,
  context: GridContext,
): RegistrationCell => {
  const key = buildSlotKey(template.id, date);
  const pick = context.picks[key];
  const savedRow = context.savedRowsByKey.get(key);
  const holders = context.overview.teamRows
    .filter((row) => buildRowSlotKey(row) === key)
    .map((row) => ({
      memberId: row.memberId,
      name: row.memberName,
      hours: readRowMinutes(row) / MINUTES_PER_HOUR,
    }));
  const freeSeats = Math.max(
    0,
    template.headcount -
      Math.max(holders.length, context.overview.takenSeats[key] ?? 0),
  );
  const { startsAt } = computeShiftInstants({
    date,
    startTime: template.startTime,
    endTime: template.endTime,
  });
  const hasStarted = Date.parse(startsAt) <= context.now.getTime();
  const status: RegistrationCellStatus =
    pick !== undefined
      ? 'MINE'
      : savedRow !== undefined
        ? 'DROPPED'
        : freeSeats === 0
          ? 'TAKEN'
          : context.canAddNow && !hasStarted
            ? 'OPEN'
            : 'CLOSED';
  const hours =
    pick?.hours ??
    (savedRow === undefined
      ? isVariableLengthTemplate(template)
        ? (template.minHours ?? 0)
        : readTemplateMinutes(template, date) / MINUTES_PER_HOUR
      : readRowMinutes(savedRow) / MINUTES_PER_HOUR);

  return {
    key,
    templateId: template.id,
    date,
    status,
    holders,
    freeSeats,
    hours,
    isRequired: template.isRequired,
    canRemove:
      status === 'MINE' && (savedRow === undefined || savedRow.canCancel),
    canRestore: status === 'DROPPED',
    canAdd: status === 'OPEN',
    hourOptions:
      status === 'MINE'
        ? listHourOptions({
            template,
            savedRow,
            canAddNow: context.canAddNow,
          })
        : [],
  };
};

const sortTemplates = (
  templates: RegistrationOverviewTemplate[],
): RegistrationOverviewTemplate[] =>
  [...templates].sort(
    (left, right) =>
      left.startTime.localeCompare(right.startTime) ||
      left.name.localeCompare(right.name),
  );

const buildGridRows = ({
  templates,
  dates,
  overview,
  picks,
  role,
  now,
}: {
  templates: RegistrationOverviewTemplate[];
  dates: string[];
  overview: RegistrationOverview;
  picks: RegistrationPicks;
  role: ShiftRole;
  now: Date;
}): RegistrationGridRow[] => {
  const context: GridContext = {
    overview,
    picks,
    savedRowsByKey: readSavedRowsByKey(overview.myRows),
    canAddNow: isRegistrationOpen({ overview, role, now }),
    now,
  };

  return sortTemplates(templates).map((template) => ({
    template,
    cells: dates.map((date) => buildCell(template, date, context)),
  }));
};

const listWeekdayDates = (weekStart: string): string[] =>
  Array.from({ length: WEEKDAY_COUNT }, (_unused, index) =>
    addDaysToIsoDate(weekStart, index),
  );

export const listWeekendDates = (weekStart: string): string[] => [
  addDaysToIsoDate(weekStart, SATURDAY_OFFSET),
  addDaysToIsoDate(weekStart, SUNDAY_OFFSET),
];

type GridInput = {
  overview: RegistrationOverview;
  picks: RegistrationPicks;
  role: ShiftRole;
  now: Date;
};

export const buildWeekendGrid = ({
  overview,
  picks,
  role,
  now,
}: GridInput): RegistrationGridRow[] =>
  buildGridRows({
    templates: overview.templates.filter(
      (template) => template.dayKind === 'WEEKEND',
    ),
    dates: listWeekendDates(overview.weekStart),
    overview,
    picks,
    role,
    now,
  });

// The route sends the extra night only to members on its list (AC-6), so an
// empty result means the block is not shown.
export const buildExtraNightGrid = ({
  overview,
  picks,
  role,
  now,
}: GridInput): RegistrationGridRow[] =>
  buildGridRows({
    templates: overview.templates.filter(
      (template) =>
        template.dayKind === 'WEEKDAY' && isVariableLengthTemplate(template),
    ),
    dates: listWeekdayDates(overview.weekStart),
    overview,
    picks,
    role,
    now,
  });

// Required seats still free once the member's own picks are counted.
export const countOpenRequiredSeats = (rows: RegistrationGridRow[]): number =>
  rows
    .flatMap((row) => row.cells)
    .filter((cell) => cell.isRequired)
    .reduce(
      (total, cell) =>
        total + Math.max(0, cell.freeSeats - (cell.status === 'MINE' ? 1 : 0)),
      0,
    );

export type FixedDay = { date: string; rows: RegistrationOverviewRow[] };

export const buildFixedDays = (
  overview: Pick<RegistrationOverview, 'weekStart' | 'myRows'>,
): FixedDay[] =>
  listWeekdayDates(overview.weekStart).map((date) => ({
    date,
    rows: overview.myRows.filter(
      (row) => row.kind === 'FIXED' && row.date === date,
    ),
  }));

// The heading names the fixed shift when every fixed row shares one window.
export const readSharedFixedShift = (
  myRows: RegistrationOverviewRow[],
): Pick<
  RegistrationOverviewRow,
  'templateName' | 'templateCode' | 'startTime' | 'endTime'
> | null => {
  const fixedRows = myRows.filter((row) => row.kind === 'FIXED');
  const [first] = fixedRows;

  if (
    first === undefined ||
    fixedRows.some(
      (row) =>
        row.shiftTemplateId !== first.shiftTemplateId ||
        row.startTime !== first.startTime ||
        row.endTime !== first.endTime,
    )
  ) {
    return null;
  }

  return {
    templateName: first.templateName,
    templateCode: first.templateCode,
    startTime: first.startTime,
    endTime: first.endTime,
  };
};
