import { vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type CrispResponseWaitRow } from '../../../types/crisp-response-wait-row';
import { type MonthlyTimesheetRow } from '../../../types/monthly-timesheet-row';
import { type ShiftMemberRow } from '../../../types/shift-member-row';
import { type SpecialDayRow } from '../../../types/special-day-row';
import { type TimesheetShiftRow } from '../../../types/timesheet-shift-row';

export type TimesheetStore = {
  shifts: TimesheetShiftRow[];
  waits: CrispResponseWaitRow[];
  shiftMembers: ShiftMemberRow[];
  timesheets: MonthlyTimesheetRow[];
  specialDays: SpecialDayRow[];
  names: Record<string, string>;
};

export type RecordedMutation = {
  name: string;
  args: { id?: string; data: Record<string, unknown> };
};

type Condition = Record<string, unknown>;

const readComparable = (value: unknown): number | string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value))
    ? Date.parse(value)
    : (value as string);

// Just the operators the timesheet queries use, so a wrong filter in a util
// shows up as wrong rows in a test.
export const matches = (
  row: Record<string, unknown>,
  filter: Condition,
): boolean =>
  Object.entries(filter).every(([key, condition]) => {
    if (key === 'and') {
      return (condition as Condition[]).every((clause) => matches(row, clause));
    }

    const [operator, operand] = Object.entries(condition as Condition)[0];
    const value = row[key];

    switch (operator) {
      case 'eq':
        return value === operand;
      case 'in':
        return (operand as unknown[]).includes(value);
      case 'gte':
        return (
          value !== null &&
          value !== undefined &&
          readComparable(value) >= readComparable(operand)
        );
      case 'lt':
        return (
          value !== null &&
          value !== undefined &&
          readComparable(value) < readComparable(operand)
        );
      case 'lte':
        return (
          value !== null &&
          value !== undefined &&
          readComparable(value) <= readComparable(operand)
        );
      case 'like':
        return (
          typeof value === 'string' &&
          value.startsWith(String(operand).replace(/%$/, ''))
        );
      case 'is':
        return operand === 'NULL'
          ? value === null || value === undefined
          : value !== null && value !== undefined;
      default:
        throw new Error(`Unsupported operator ${operator}`);
    }
  });

export type QueryArgs = {
  filter?: Condition;
  first?: number;
  after?: string;
};

const namesDeletedAt = (filter: Condition): boolean =>
  'deletedAt' in filter ||
  ((filter.and as Condition[] | undefined) ?? []).some(namesDeletedAt);

// Like the API, soft-deleted rows only show when the filter names deletedAt.
export const page = (rows: object[], { filter, first, after }: QueryArgs) => {
  const filtered = rows.filter((row) => {
    const record = row as Record<string, unknown>;

    if (filter === undefined || !namesDeletedAt(filter)) {
      if (record.deletedAt !== null && record.deletedAt !== undefined) {
        return false;
      }
    }

    return filter === undefined ? true : matches(record, filter);
  });
  const start = after === undefined ? 0 : Number(after);
  const end = start + (first ?? filtered.length);

  return {
    edges: filtered.slice(start, end).map((node) => ({ node: { ...node } })),
    pageInfo: {
      hasNextPage: end < filtered.length,
      endCursor: String(end),
    },
  };
};

const TIMESHEET_DEFAULTS = {
  confirmation: 'PENDING',
  disputeNote: null,
  resolutionNote: null,
  lockedAt: null,
  computedAt: null,
  reopenedAt: null,
} as const;

export const createTimesheetFakeClient = (
  getStore: () => TimesheetStore,
  recorded: RecordedMutation[],
): ApiClient => ({
  query: vi.fn(async (request: Record<string, unknown>) => {
    const store = getStore();
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args?: QueryArgs },
    ];
    const args = definition.__args ?? {};

    if (name === 'workspaceMembers') {
      const ids = (args.filter as { id: { in: string[] } }).id.in;

      return {
        workspaceMembers: {
          edges: ids
            .filter((memberId) => store.names[memberId] !== undefined)
            .map((memberId) => ({
              node: {
                id: memberId,
                name: { firstName: store.names[memberId], lastName: null },
              },
            })),
        },
      };
    }

    const tables: Record<string, object[]> = {
      shifts: store.shifts,
      crispResponseWaits: store.waits,
      shiftMembers: store.shiftMembers,
      monthlyTimesheets: store.timesheets,
      specialDays: store.specialDays,
    };

    if (tables[name] === undefined) {
      // shiftSettings and the like: nothing stored, the defaults stand in.
      return { [name]: { edges: [] } };
    }

    return { [name]: page(tables[name], args) };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    const store = getStore();
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: RecordedMutation['args'] },
    ];

    recorded.push({ name, args: definition.__args });

    if (name === 'createMonthlyTimesheet') {
      const created = {
        ...TIMESHEET_DEFAULTS,
        ...definition.__args.data,
        id: `timesheet-new-${store.timesheets.length}`,
      } as MonthlyTimesheetRow;

      store.timesheets.push(created);

      return { createMonthlyTimesheet: { ...created } };
    }

    if (name === 'updateMonthlyTimesheet') {
      const row = store.timesheets.find(
        (timesheet) => timesheet.id === definition.__args.id,
      );

      Object.assign(row ?? {}, definition.__args.data);

      return { updateMonthlyTimesheet: { ...row } };
    }

    return { [name]: { id: 'log-1' } };
  }),
});

export const emptyTimesheetStore = (): TimesheetStore => ({
  shifts: [],
  waits: [],
  shiftMembers: [],
  timesheets: [],
  specialDays: [],
  names: {},
});
