import { vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type MonthlyTimesheetRow } from '../../../types/monthly-timesheet-row';
import { type ShiftMemberRow } from '../../../types/shift-member-row';
import { type ShiftRow } from '../../../types/shift-row';
import { type ShiftTemplateRow } from '../../../types/shift-template-row';
import { type ShiftWeekSubmissionRow } from '../../../types/shift-week-submission-row';
import { type SpecialDayRow } from '../../../types/special-day-row';
import { page, type QueryArgs } from './timesheet-fake-client';

export type ScheduleStore = {
  shifts: ShiftRow[];
  shiftTemplates: ShiftTemplateRow[];
  shiftMembers: ShiftMemberRow[];
  specialDays: SpecialDayRow[];
  timesheets: MonthlyTimesheetRow[];
  submissions: ShiftWeekSubmissionRow[];
  notifications: Record<string, unknown>[];
  names: Record<string, string>;
};

export type ScheduleMutation = {
  name: string;
  args: { id?: string; data: Record<string, unknown> };
};

export const emptyScheduleStore = (): ScheduleStore => ({
  shifts: [],
  shiftTemplates: [],
  shiftMembers: [],
  specialDays: [],
  timesheets: [],
  submissions: [],
  notifications: [],
  names: {},
});

// Filters through the same operators the routes use, so a wrong filter shows
// up as wrong rows; bell rows land in the store, so notify's dedupe is real.
export const createScheduleFakeClient = (
  getStore: () => ScheduleStore,
  recorded: ScheduleMutation[],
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
      shiftWeekSubmissions: store.submissions,
      shiftNotifications: store.notifications,
    };

    // shiftSettings has no row: the defaults stand in.
    return { [name]: page(tables[name] ?? [], args) };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    const store = getStore();
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: ScheduleMutation['args'] },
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

    if (name === 'createShiftNotification') {
      const created = {
        readAt: null,
        mattermostStatus: null,
        mattermostError: null,
        createdAt: new Date().toISOString(),
        ...definition.__args.data,
        id: `notification-${store.notifications.length}`,
      };

      store.notifications.push(created);

      return { createShiftNotification: { ...created } };
    }

    return { [name]: { id: 'log-1' } };
  }),
});
