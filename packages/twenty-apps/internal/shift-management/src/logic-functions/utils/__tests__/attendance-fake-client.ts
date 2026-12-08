import { vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type CrispResponseWaitRow } from '../../../types/crisp-response-wait-row';
import { type MonthlyTimesheetRow } from '../../../types/monthly-timesheet-row';
import { type ShiftMemberRow } from '../../../types/shift-member-row';
import { type ShiftRequestRow } from '../../../types/shift-request-row';
import { type ShiftRow } from '../../../types/shift-row';
import { type ShiftTemplateRow } from '../../../types/shift-template-row';
import { type SpecialDayRow } from '../../../types/special-day-row';
import { page, type QueryArgs } from './timesheet-fake-client';

export type AttendanceStore = {
  shifts: ShiftRow[];
  shiftTemplates: ShiftTemplateRow[];
  shiftMembers: ShiftMemberRow[];
  specialDays: SpecialDayRow[];
  timesheets: MonthlyTimesheetRow[];
  requests: ShiftRequestRow[];
  activityLogs: Record<string, unknown>[];
  waits: CrispResponseWaitRow[];
  names: Record<string, string>;
};

export type AttendanceMutation = {
  name: string;
  args: { id?: string; data: Record<string, unknown> };
};

export const emptyAttendanceStore = (): AttendanceStore => ({
  shifts: [],
  shiftTemplates: [],
  shiftMembers: [],
  specialDays: [],
  timesheets: [],
  requests: [],
  activityLogs: [],
  waits: [],
  names: {},
});

export const createAttendanceFakeClient = (
  getStore: () => AttendanceStore,
  recorded: AttendanceMutation[],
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
      shiftTemplates: store.shiftTemplates,
      shiftMembers: store.shiftMembers,
      specialDays: store.specialDays,
      monthlyTimesheets: store.timesheets,
      shiftRequests: store.requests,
      shiftActivityLogs: store.activityLogs,
      crispResponseWaits: store.waits,
    };

    // shiftSettings has no row: the defaults stand in.
    return { [name]: page(tables[name] ?? [], args) };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    const store = getStore();
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: AttendanceMutation['args'] },
    ];

    recorded.push({ name, args: definition.__args });

    if (name === 'createShift') {
      const created = {
        ...definition.__args.data,
        id: `shift-new-${store.shifts.length}`,
      } as ShiftRow;

      store.shifts.push(created);

      return { createShift: { ...created } };
    }

    if (name === 'updateShift') {
      const row = store.shifts.find(
        (shift) => shift.id === definition.__args.id,
      );

      Object.assign(row ?? {}, definition.__args.data);

      return { updateShift: { ...row } };
    }

    return { [name]: { id: 'log-1' } };
  }),
});
