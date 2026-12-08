import { beforeEach, describe, expect, it } from 'vitest';

import {
  buildLateCancelledShift,
  buildShiftMember,
  buildTimesheetRow,
  buildWait,
  buildWorkedShift,
  HOLIDAY_DATE,
  TIMESHEET_MONTH,
} from '../../../utils/__tests__/timesheet-fixtures';
import { isMonthLocked } from '../is-month-locked.util';
import { createLiveAppClient } from './live-api-client';
import { runMonthlyCompute } from '../run-monthly-compute.util';
import {
  createTimesheetFakeClient,
  emptyTimesheetStore,
  type RecordedMutation,
  type TimesheetStore,
} from './timesheet-fake-client';

const NOW = new Date('2026-12-01T00:00:00+07:00');

let store: TimesheetStore;
const recorded: RecordedMutation[] = [];

const client = createLiveAppClient(
  createTimesheetFakeClient(() => store, recorded),
);

const compute = (month: string = TIMESHEET_MONTH) =>
  runMonthlyCompute(client, month, NOW);

const writesNamed = (name: string) =>
  recorded.filter((mutation) => mutation.name === name);

beforeEach(() => {
  store = emptyTimesheetStore();
  recorded.length = 0;
  store.specialDays = [
    {
      id: 'holiday-1',
      name: 'Holiday',
      kind: 'SPECIFIC',
      month: null,
      day: null,
      date: HOLIDAY_DATE,
      multiplier: 2,
      isActive: true,
    },
  ];
  store.shiftMembers = [
    buildShiftMember({ id: 'sm-1', memberId: 'member-1' }),
    buildShiftMember({ id: 'sm-2', memberId: 'member-2' }),
  ];
});

describe('runMonthlyCompute rows', () => {
  it('creates one row per active CS with the computed figures and computedAt', async () => {
    store.shifts = [
      buildWorkedShift({ hours: 5 }),
      buildWorkedShift({
        date: HOLIDAY_DATE,
        hours: 5,
        rateMultiplier: null,
        memberId: 'member-2',
      }),
      buildLateCancelledShift({ memberId: 'member-2', hours: 4 }),
    ];

    expect(await compute()).toEqual({
      created: 2,
      updated: 0,
      skippedLocked: 0,
    });

    const rows = writesNamed('createMonthlyTimesheet').map(
      (mutation) => mutation.args.data,
    );

    expect(rows).toEqual([
      expect.objectContaining({
        month: TIMESHEET_MONTH,
        memberId: 'member-1',
        shiftCount: 1,
        regularMinutes: 300,
        convertedMinutes: 300,
        computedAt: NOW.toISOString(),
      }),
      expect.objectContaining({
        memberId: 'member-2',
        holiday2Minutes: 300,
        convertedMinutes: 600,
        lateCancelCount: 1,
        lateCancelMinutes: 240,
      }),
    ]);
  });

  it('titles each row with the member and the month', async () => {
    store.names = { 'member-1': 'An', 'member-2': 'Bình' };

    await compute();

    expect(
      writesNamed('createMonthlyTimesheet').map(
        (mutation) => mutation.args.data.name,
      ),
    ).toEqual([`An · ${TIMESHEET_MONTH}`, `Bình · ${TIMESHEET_MONTH}`]);
  });

  it('never titles a row with a member id when the name is unknown', async () => {
    await compute();

    expect(
      writesNamed('createMonthlyTimesheet').map(
        (mutation) => mutation.args.data.name,
      ),
    ).toEqual([
      `Unknown member · ${TIMESHEET_MONTH}`,
      `Unknown member · ${TIMESHEET_MONTH}`,
    ]);
  });

  it('still creates a zero row for an active CS with no segments', async () => {
    await compute();

    expect(writesNamed('createMonthlyTimesheet')).toHaveLength(2);
    expect(store.timesheets.every((row) => row.shiftCount === 0)).toBe(true);
  });

  it('gives a manager or a member who left a row only when there is something to show', async () => {
    store.shiftMembers = [
      buildShiftMember({ id: 'sm-1', memberId: 'member-1' }),
      buildShiftMember({
        id: 'sm-m',
        memberId: 'manager-1',
        memberRole: 'MANAGER',
      }),
      buildShiftMember({
        id: 'sm-x',
        memberId: 'member-gone',
        isActive: false,
        leftAt: '2026-11-20T00:00:00.000Z',
      }),
    ];
    store.shifts = [
      buildWorkedShift({ memberId: 'manager-1', hours: 2 }),
      buildWorkedShift({ memberId: 'member-gone', hours: 3 }),
      buildWorkedShift({
        date: '2026-11-04',
        memberId: 'member-nobody',
        status: 'UPCOMING',
        workingMinutes: null,
      }),
    ];

    await compute();

    expect(store.timesheets.map((row) => row.memberId).sort()).toEqual([
      'manager-1',
      'member-1',
      'member-gone',
    ]);
  });

  it('reads only segments that start inside the ICT month and skips legacy rows', async () => {
    store.shifts = [
      buildWorkedShift({ hours: 5 }),
      buildWorkedShift({
        date: '2026-12-01',
        hours: 5,
        startsAt: '2026-11-30T17:00:00.000Z',
        endsAt: '2026-11-30T22:00:00.000Z',
      }),
      buildWorkedShift({ startsAt: null, endsAt: null, hours: 7 }),
    ];

    await compute();

    expect(
      store.timesheets.find((row) => row.memberId === 'member-1')?.shiftCount,
    ).toBe(1);
  });

  it('reads every page of a long month', async () => {
    store.shifts = Array.from({ length: 450 }, () =>
      buildWorkedShift({ hours: 1 }),
    );

    await compute();

    expect(
      store.timesheets.find((row) => row.memberId === 'member-1')?.shiftCount,
    ).toBe(450);
  });

  it('counts slow waits and leaves out an ignored one', async () => {
    store.waits = [
      buildWait({ id: 'slow', level: 'SLOW' }),
      buildWait({ id: 'very-slow', level: 'VERY_SLOW', waitMinutes: 41 }),
      buildWait({
        id: 'ignored',
        level: 'VERY_SLOW',
        ignoredAt: '2026-11-13T02:00:00.000Z',
        ignoredById: 'manager-1',
        ignoreReason: 'Customer asked to wait',
      }),
      buildWait({ id: 'ok', level: 'OK', waitMinutes: 3 }),
    ];

    await compute();

    const row = store.timesheets.find((item) => item.memberId === 'member-1');

    expect(row?.slowReplyCount).toBe(1);
    expect(row?.verySlowReplyCount).toBe(1);
  });

  it('counts a wait nobody answered at the level its age reached', async () => {
    store.waits = [
      buildWait({
        id: 'never-answered',
        level: 'PENDING',
        endedAt: null,
        endedBy: null,
        waitMinutes: null,
      }),
      buildWait({
        id: 'resolved-late',
        level: 'VERY_SLOW',
        endedBy: 'CLOSED',
      }),
    ];

    await compute();

    const row = store.timesheets.find((item) => item.memberId === 'member-1');

    expect(row?.slowReplyCount).toBe(0);
    expect(row?.verySlowReplyCount).toBe(2);
  });
});

describe('runMonthlyCompute refresh', () => {
  it('updates an existing row in place and keeps its confirmation, notes and lock state', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'timesheet-a',
        memberId: 'member-1',
        regularMinutes: 60,
        shiftCount: 1,
        confirmation: 'DISPUTED',
        disputeNote: 'Missing the 12th',
        resolutionNote: 'Looking into it',
      }),
    ];
    store.shifts = [buildWorkedShift({ hours: 5 })];

    expect(await compute()).toEqual({
      created: 1,
      updated: 1,
      skippedLocked: 0,
    });

    const [update] = writesNamed('updateMonthlyTimesheet');

    expect(update.args.id).toBe('timesheet-a');
    expect(update.args.data).toEqual(
      expect.objectContaining({
        regularMinutes: 300,
        shiftCount: 1,
        computedAt: NOW.toISOString(),
      }),
    );
    expect(update.args.data).not.toHaveProperty('confirmation');
    expect(update.args.data).not.toHaveProperty('reopenedAt');
    expect(update.args.data).not.toHaveProperty('disputeNote');
    expect(update.args.data).not.toHaveProperty('lockedAt');
    expect(store.timesheets[0].confirmation).toBe('DISPUTED');
  });

  it('gives a row stored without a title its title on the refresh', async () => {
    store.names = { 'member-1': 'An' };
    store.timesheets = [buildTimesheetRow({ memberId: 'member-1' })];

    await compute();

    expect(writesNamed('updateMonthlyTimesheet')[0].args.data).toMatchObject({
      name: `An · ${TIMESHEET_MONTH}`,
    });
  });

  it('asks a member who confirmed to confirm again when a figure moved', async () => {
    store.timesheets = [
      buildTimesheetRow({
        memberId: 'member-1',
        regularMinutes: 60,
        shiftCount: 1,
        convertedMinutes: 60,
        confirmation: 'CONFIRMED',
      }),
    ];
    store.shifts = [buildWorkedShift({ hours: 5 })];

    await compute();

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'PENDING',
      reopenedAt: NOW.toISOString(),
    });
  });

  it('keeps a confirmation when the figures are unchanged', async () => {
    store.timesheets = [
      buildTimesheetRow({
        memberId: 'member-1',
        regularMinutes: 300,
        shiftCount: 1,
        convertedMinutes: 300,
        confirmation: 'CONFIRMED',
      }),
    ];
    store.shifts = [buildWorkedShift({ hours: 5 })];

    await compute();

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'CONFIRMED',
      reopenedAt: null,
    });
  });

  it('refreshes only the oldest of two rows for one member', async () => {
    store.timesheets = [
      buildTimesheetRow({ id: 'first', memberId: 'member-1' }),
      buildTimesheetRow({ id: 'second', memberId: 'member-1' }),
    ];
    store.shifts = [buildWorkedShift({ hours: 5 })];

    await compute();

    expect(
      writesNamed('updateMonthlyTimesheet').map((mutation) => mutation.args.id),
    ).toEqual(['first']);
  });
});

describe('runMonthlyCompute locked months', () => {
  it('skips a locked row, untouched, and still refreshes an unlocked one', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'locked',
        memberId: 'member-1',
        regularMinutes: 60,
        lockedAt: '2026-12-02T01:00:00.000Z',
      }),
      buildTimesheetRow({ id: 'open', memberId: 'member-2' }),
    ];
    store.shifts = [
      buildWorkedShift({ hours: 5 }),
      buildWorkedShift({ hours: 2, memberId: 'member-2' }),
    ];

    expect(await compute()).toEqual({
      created: 0,
      updated: 1,
      skippedLocked: 1,
    });
    expect(store.timesheets[0].regularMinutes).toBe(60);
    expect(store.timesheets[1].regularMinutes).toBe(120);
  });

  it('adds no row to a locked month', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'locked',
        memberId: 'member-1',
        lockedAt: '2026-12-02T01:00:00.000Z',
      }),
    ];

    expect(await compute()).toEqual({
      created: 0,
      updated: 0,
      skippedLocked: 2,
    });
    expect(writesNamed('createMonthlyTimesheet')).toHaveLength(0);
    expect(writesNamed('updateMonthlyTimesheet')).toHaveLength(0);
  });

  it('does not touch another month', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'october',
        month: '2026-10',
        memberId: 'member-1',
        lockedAt: '2026-11-02T01:00:00.000Z',
      }),
    ];

    expect(await compute()).toEqual({
      created: 2,
      updated: 0,
      skippedLocked: 0,
    });
  });
});

describe('isMonthLocked', () => {
  it('is false for a month with no rows or only unlocked rows', async () => {
    expect(await isMonthLocked(client, TIMESHEET_MONTH)).toBe(false);

    store.timesheets = [buildTimesheetRow()];

    expect(await isMonthLocked(client, TIMESHEET_MONTH)).toBe(false);
  });

  it('is true as soon as one row of the month carries lockedAt', async () => {
    store.timesheets = [
      buildTimesheetRow({ id: 'a', memberId: 'member-1' }),
      buildTimesheetRow({
        id: 'b',
        memberId: 'member-2',
        lockedAt: '2026-12-02T01:00:00.000Z',
      }),
    ];

    expect(await isMonthLocked(client, TIMESHEET_MONTH)).toBe(true);
  });

  it('ignores a lock on another month', async () => {
    store.timesheets = [
      buildTimesheetRow({
        month: '2026-10',
        lockedAt: '2026-11-02T01:00:00.000Z',
      }),
    ];

    expect(await isMonthLocked(client, TIMESHEET_MONTH)).toBe(false);
  });
});
