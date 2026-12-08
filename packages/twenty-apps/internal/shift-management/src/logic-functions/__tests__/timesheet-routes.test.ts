import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildLateCancelledShift,
  buildShiftMember,
  buildTimesheetRow,
  buildWorkedShift,
} from '../../utils/__tests__/timesheet-fixtures';
import timesheetConfirm from '../timesheet-confirm';
import timesheetExport from '../timesheet-export';
import timesheetGet from '../timesheet-get';
import timesheetLock from '../timesheet-lock';
import timesheetRecompute from '../timesheet-recompute';
import timesheetResolve from '../timesheet-resolve';
import { forbidden } from '../utils/http-response.util';
import { readShiftAccess } from '../utils/read-shift-access.util';
import {
  createTimesheetFakeClient,
  emptyTimesheetStore,
  type RecordedMutation,
  type TimesheetStore,
} from '../utils/__tests__/timesheet-fake-client';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

let store: TimesheetStore;
const recorded: RecordedMutation[] = [];
const fakeClient = createTimesheetFakeClient(() => store, recorded);

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));

const CS_ACCESS = { workspaceMemberId: 'member-1', role: 'CS', member: null };
const MANAGER_ACCESS = {
  workspaceMemberId: 'manager-1',
  role: 'MANAGER',
  member: null,
};

// Inside the confirmation window of November (it closes 00:00 ICT on 4 December).
const NOW = new Date('2026-12-02T09:00:00+07:00');

const givenAccess = (access: typeof CS_ACCESS) => {
  vi.mocked(readShiftAccess).mockResolvedValue(access as never);
};

const callPost = async (
  route: typeof timesheetConfirm,
  body: Record<string, unknown>,
) =>
  (await route.config.handler(
    { body } as never,
    { workspaceMemberId: 'member-1' } as never,
  )) as Record<string, unknown>;

const callGet = async (
  route: typeof timesheetGet,
  queryStringParameters: Record<string, string> = {},
) =>
  (await route.config.handler(
    { queryStringParameters } as never,
    { workspaceMemberId: 'member-1' } as never,
  )) as Record<string, unknown>;

const writesNamed = (name: string) =>
  recorded.filter((mutation) => mutation.name === name);

const LOCKED_AT = '2026-12-02T01:00:00.000Z';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  store = emptyTimesheetStore();
  recorded.length = 0;
  givenAccess(MANAGER_ACCESS);
  vi.mocked(fakeClient.query).mockClear();
  vi.mocked(fakeClient.mutation).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  ['timesheet-get', () => callGet(timesheetGet), 'READ'],
  [
    'timesheet-recompute',
    () => callPost(timesheetRecompute, { month: '2026-11' }),
    'MANAGE',
  ],
  [
    'timesheet-lock',
    () => callPost(timesheetLock, { month: '2026-11', locked: true }),
    'MANAGE',
  ],
  [
    'timesheet-confirm',
    () => callPost(timesheetConfirm, { month: '2026-11', action: 'CONFIRM' }),
    'READ',
  ],
  [
    'timesheet-resolve',
    () =>
      callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: 'ok',
      }),
    'MANAGE',
  ],
  ['timesheet-export', () => callGet(timesheetExport), 'MANAGE'],
] as const)('%s access', (_name, call, level) => {
  it(`asks for ${level} access and answers a denial as is, touching no data`, async () => {
    const denial = forbidden('You do not have permission to do this.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await call()).toBe(denial);
    expect(readShiftAccess).toHaveBeenCalledWith(
      { workspaceMemberId: 'member-1' },
      level,
    );
    expect(fakeClient.query).not.toHaveBeenCalled();
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('timesheet-get', () => {
  beforeEach(() => {
    store.names = { 'member-1': 'Trần Minh', 'member-2': 'An Nguyễn' };
    store.timesheets = [
      buildTimesheetRow({
        id: 'row-1',
        memberId: 'member-1',
        regularMinutes: 300,
        convertedMinutes: 300,
        lateCount: 1,
        confirmation: 'CONFIRMED',
        computedAt: '2026-11-30T17:00:00.000Z',
      }),
      buildTimesheetRow({
        id: 'row-2',
        memberId: 'member-2',
        regularMinutes: 120,
        convertedMinutes: 120,
        lateCount: 2,
      }),
      buildTimesheetRow({
        id: 'row-oct',
        month: '2026-10',
        memberId: 'member-1',
        regularMinutes: 999,
      }),
    ];
  });

  it("gives a manager every member's row of the month, sorted by name, with totals and counts", async () => {
    const result = await callGet(timesheetGet, { month: '2026-11' });

    expect(result).toMatchObject({
      success: true,
      month: '2026-11',
      isLocked: false,
      lockedAt: null,
      computedAt: '2026-11-30T17:00:00.000Z',
      hasMonthEnded: true,
      isConfirmationOpen: true,
      confirmClosesAt: '2026-12-03T17:00:00.000Z',
      memberCount: 2,
      confirmationCounts: { pending: 1, confirmed: 1, disputed: 0 },
    });
    expect(
      (result.rows as { memberName: string }[]).map((row) => row.memberName),
    ).toEqual(['An Nguyễn', 'Trần Minh']);
    expect(result.totals).toMatchObject({
      regularMinutes: 420,
      lateCount: 3,
      convertedMinutes: 420,
    });
  });

  it('defaults to the previous ICT month', async () => {
    expect(await callGet(timesheetGet)).toMatchObject({
      month: '2026-11',
      memberCount: 2,
    });
  });

  it('rejects a malformed month', async () => {
    expect(await callGet(timesheetGet, { month: '2026-13' })).toEqual({
      success: false,
      error: 'month must be in the form YYYY-MM.',
    });
  });

  it('gives a CS only their own row', async () => {
    givenAccess(CS_ACCESS);

    const result = await callGet(timesheetGet, { month: '2026-11' });
    const rows = result.rows as { memberId: string; isOwnRow: boolean }[];

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ memberId: 'member-1', isOwnRow: true });
    expect(result).toMatchObject({
      memberCount: 1,
      confirmationCounts: { pending: 0, confirmed: 1, disputed: 0 },
    });
    expect(result.totals).toMatchObject({ regularMinutes: 300, lateCount: 1 });
    expect(JSON.stringify(result)).not.toContain('member-2');
  });

  it('reports a lock and closes the confirmation after the deadline', async () => {
    store.timesheets[1].lockedAt = LOCKED_AT;
    vi.setSystemTime(new Date('2026-12-04T00:00:00+07:00'));

    expect(await callGet(timesheetGet, { month: '2026-11' })).toMatchObject({
      isLocked: true,
      lockedAt: LOCKED_AT,
      isConfirmationOpen: false,
    });
  });

  it('shows a single row when a race left two for one member', async () => {
    store.timesheets.push(
      buildTimesheetRow({ id: 'row-1-dup', memberId: 'member-1' }),
    );

    expect(
      (await callGet(timesheetGet, { month: '2026-11' })).memberCount,
    ).toBe(2);
  });

  describe('per-shift detail', () => {
    beforeEach(() => {
      store.shifts = [
        buildWorkedShift({ hours: 5 }),
        buildLateCancelledShift({ hours: 4 }),
        buildWorkedShift({ hours: 8, memberId: 'member-2' }),
      ];
    });

    it("lists a member's segments of the month, with the lost minutes of a late cancel", async () => {
      const result = await callGet(timesheetGet, {
        month: '2026-11',
        memberId: 'member-1',
      });
      const { detail } = result as {
        detail: {
          memberId: string;
          shifts: { status: string; lostMinutes: number }[];
        };
      };

      expect(detail.memberId).toBe('member-1');
      expect(detail.shifts.map((shift) => shift.status).sort()).toEqual([
        'CANCELLED',
        'COMPLETED',
      ]);
      expect(
        detail.shifts.find((shift) => shift.status === 'CANCELLED')
          ?.lostMinutes,
      ).toBe(240);
      expect(
        detail.shifts.find((shift) => shift.status === 'COMPLETED')
          ?.lostMinutes,
      ).toBe(0);
    });

    it('lets a CS read their own detail and refuses another member with a 403', async () => {
      givenAccess(CS_ACCESS);

      expect(
        await callGet(timesheetGet, { month: '2026-11', memberId: 'member-1' }),
      ).toMatchObject({ success: true });
      expect(
        await callGet(timesheetGet, { month: '2026-11', memberId: 'member-2' }),
      ).toEqual(forbidden('You do not have permission to do this.'));
    });

    it('has no detail without a member id', async () => {
      expect(
        await callGet(timesheetGet, { month: '2026-11' }),
      ).not.toHaveProperty('detail');
    });
  });
});

describe('timesheet-recompute', () => {
  beforeEach(() => {
    store.shiftMembers = [buildShiftMember({ memberId: 'member-1' })];
    store.shifts = [buildWorkedShift({ hours: 5 })];
  });

  it.each([undefined, '2026-1', 'November'])(
    'requires a well-formed month (%s)',
    async (month) => {
      expect(await callPost(timesheetRecompute, { month })).toEqual({
        success: false,
        error: 'month must be in the form YYYY-MM.',
      });
      expect(fakeClient.mutation).not.toHaveBeenCalled();
    },
  );

  it('computes the month and logs it once', async () => {
    expect(await callPost(timesheetRecompute, { month: '2026-11' })).toEqual({
      success: true,
      month: '2026-11',
      created: 1,
      updated: 0,
      skippedLocked: 0,
    });
    expect(writesNamed('createMonthlyTimesheet')[0].args.data).toMatchObject({
      memberId: 'member-1',
      regularMinutes: 300,
    });
    expect(writesNamed('createShiftActivityLog')).toHaveLength(1);
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      actorMemberId: 'manager-1',
      action: 'TIMESHEET_RECOMPUTE',
      entityId: '2026-11',
    });
  });

  it('refuses a locked month and writes nothing', async () => {
    store.timesheets = [buildTimesheetRow({ lockedAt: LOCKED_AT })];

    expect(await callPost(timesheetRecompute, { month: '2026-11' })).toEqual({
      success: false,
      error: 'This month is locked. Unlock it before recomputing.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('timesheet-lock', () => {
  beforeEach(() => {
    store.timesheets = [
      buildTimesheetRow({ id: 'a', memberId: 'member-1' }),
      buildTimesheetRow({ id: 'b', memberId: 'member-2' }),
    ];
  });

  it('requires a month and a true or false', async () => {
    expect(await callPost(timesheetLock, { locked: true })).toEqual({
      success: false,
      error: 'month must be in the form YYYY-MM.',
    });
    expect(
      await callPost(timesheetLock, { month: '2026-11', locked: 'yes' }),
    ).toEqual({ success: false, error: 'locked must be true or false.' });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('locks every row of the month with one instant and logs it', async () => {
    expect(
      await callPost(timesheetLock, { month: '2026-11', locked: true }),
    ).toEqual({
      success: true,
      month: '2026-11',
      isLocked: true,
      changedRowCount: 2,
    });
    expect(store.timesheets.map((row) => row.lockedAt)).toEqual([
      NOW.toISOString(),
      NOW.toISOString(),
    ]);
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      actorMemberId: 'manager-1',
      action: 'TIMESHEET_LOCK',
      entityId: '2026-11',
    });
  });

  it('changes nothing and logs nothing when the month is already locked', async () => {
    await callPost(timesheetLock, { month: '2026-11', locked: true });
    recorded.length = 0;

    expect(
      await callPost(timesheetLock, { month: '2026-11', locked: true }),
    ).toMatchObject({ success: true, isLocked: true, changedRowCount: 0 });
    expect(recorded).toHaveLength(0);
  });

  it('locks only the rows still open when the month is partly locked', async () => {
    store.timesheets[0].lockedAt = LOCKED_AT;

    expect(
      await callPost(timesheetLock, { month: '2026-11', locked: true }),
    ).toMatchObject({ changedRowCount: 1 });
    expect(store.timesheets[0].lockedAt).toBe(LOCKED_AT);
  });

  it('unlocks every row', async () => {
    store.timesheets.forEach((row) => {
      row.lockedAt = LOCKED_AT;
    });

    expect(
      await callPost(timesheetLock, { month: '2026-11', locked: false }),
    ).toEqual({
      success: true,
      month: '2026-11',
      isLocked: false,
      changedRowCount: 2,
    });
    expect(store.timesheets.map((row) => row.lockedAt)).toEqual([null, null]);
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      action: 'TIMESHEET_UNLOCK',
    });
  });

  it('refuses a month with no rows', async () => {
    expect(
      await callPost(timesheetLock, { month: '2026-10', locked: true }),
    ).toEqual({
      success: false,
      error: 'There is no timesheet for this month yet.',
    });
  });

  it('refuses to lock a month that has not ended, but lets it be unlocked', async () => {
    store.timesheets.forEach((row) => {
      row.month = '2026-12';
      row.lockedAt = LOCKED_AT;
    });

    expect(
      await callPost(timesheetLock, { month: '2026-12', locked: false }),
    ).toMatchObject({ success: true, changedRowCount: 2 });
    expect(
      await callPost(timesheetLock, { month: '2026-12', locked: true }),
    ).toEqual({
      success: false,
      error: 'A month can only be locked after it has ended.',
    });
  });
});

describe('timesheet-confirm', () => {
  beforeEach(() => {
    givenAccess(CS_ACCESS);
    store.timesheets = [
      buildTimesheetRow({ id: 'mine', memberId: 'member-1' }),
      buildTimesheetRow({ id: 'theirs', memberId: 'member-2' }),
    ];
  });

  it("confirms the caller's own row only and logs it", async () => {
    const result = await callPost(timesheetConfirm, {
      month: '2026-11',
      action: 'CONFIRM',
    });

    expect(result).toMatchObject({
      success: true,
      row: { id: 'mine', confirmation: 'CONFIRMED' },
    });
    expect(
      writesNamed('updateMonthlyTimesheet').map((write) => write.args.id),
    ).toEqual(['mine']);
    expect(store.timesheets[1].confirmation).toBe('PENDING');
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      actorMemberId: 'member-1',
      action: 'TIMESHEET_CONFIRM',
      entityId: 'mine',
    });
  });

  it('disputes with a note', async () => {
    await callPost(timesheetConfirm, {
      month: '2026-11',
      action: 'DISPUTE',
      note: 'Missing the 12th',
    });

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'DISPUTED',
      disputeNote: 'Missing the 12th',
    });
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      action: 'TIMESHEET_DISPUTE',
    });
  });

  it('refuses a dispute with no note, writing nothing', async () => {
    expect(
      await callPost(timesheetConfirm, {
        month: '2026-11',
        action: 'DISPUTE',
        note: '  ',
      }),
    ).toEqual({
      success: false,
      error: 'Explain what is wrong when you dispute the month.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('refuses another member with a 403 and writes nothing', async () => {
    expect(
      await callPost(timesheetConfirm, {
        month: '2026-11',
        action: 'CONFIRM',
        memberId: 'member-2',
      }),
    ).toEqual(forbidden('You do not have permission to do this.'));
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('refuses a manager too on a row that is not theirs', async () => {
    givenAccess(MANAGER_ACCESS);

    expect(
      await callPost(timesheetConfirm, {
        month: '2026-11',
        action: 'CONFIRM',
        memberId: 'member-1',
      }),
    ).toEqual(forbidden('You do not have permission to do this.'));
  });

  it('accepts the caller naming themself', async () => {
    expect(
      await callPost(timesheetConfirm, {
        month: '2026-11',
        action: 'CONFIRM',
        memberId: 'member-1',
      }),
    ).toMatchObject({ success: true });
  });

  it('answers on a locked row: the manager locks first, the member answers after', async () => {
    store.timesheets[0].lockedAt = LOCKED_AT;

    expect(
      await callPost(timesheetConfirm, { month: '2026-11', action: 'CONFIRM' }),
    ).toMatchObject({ success: true });
    expect(store.timesheets[0].lockedAt).toBe(LOCKED_AT);
  });

  it('refuses after day 3 of the next month and leaves the row as it is (edge 22)', async () => {
    vi.setSystemTime(new Date('2026-12-04T00:00:00+07:00'));

    expect(
      await callPost(timesheetConfirm, { month: '2026-11', action: 'CONFIRM' }),
    ).toEqual({
      success: false,
      error: 'The confirmation period for this month has ended.',
    });
    expect(store.timesheets[0].confirmation).toBe('PENDING');
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('is still open at 23:59 on day 3', async () => {
    vi.setSystemTime(new Date('2026-12-03T23:59:00+07:00'));

    expect(
      await callPost(timesheetConfirm, { month: '2026-11', action: 'CONFIRM' }),
    ).toMatchObject({ success: true });
  });

  it('rejects an unknown action and a month the caller has no row for', async () => {
    expect(
      await callPost(timesheetConfirm, { month: '2026-11', action: 'MAYBE' }),
    ).toEqual({ success: false, error: 'action must be CONFIRM or DISPUTE.' });
    expect(
      await callPost(timesheetConfirm, { month: '2026-10', action: 'CONFIRM' }),
    ).toEqual({
      success: false,
      error: 'You have no timesheet for this month.',
    });
  });
});

describe('timesheet-resolve', () => {
  beforeEach(() => {
    store.shiftMembers = [buildShiftMember({ memberId: 'member-1' })];
    store.shifts = [
      buildWorkedShift({ hours: 5 }),
      buildWorkedShift({ date: '2026-11-04', hours: 3 }),
    ];
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        regularMinutes: 300,
        shiftCount: 1,
        convertedMinutes: 300,
        confirmation: 'DISPUTED',
        disputeNote: 'Missing the 4th',
      }),
    ];
  });

  it('answers a dispute and opens the row again, keeping the figures and the member note', async () => {
    const result = await callPost(timesheetResolve, {
      month: '2026-11',
      memberId: 'member-1',
      resolutionNote: '  Checked, the 4th is paid.  ',
    });

    expect(result).toMatchObject({
      success: true,
      recomputed: false,
      row: { id: 'mine', confirmation: 'PENDING' },
    });
    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'PENDING',
      resolutionNote: 'Checked, the 4th is paid.',
      disputeNote: 'Missing the 4th',
      regularMinutes: 300,
      reopenedAt: NOW.toISOString(),
    });
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      actorMemberId: 'manager-1',
      action: 'TIMESHEET_RESOLVE',
      entityId: 'mine',
    });
  });

  it('may reply on a locked month: the figures do not change', async () => {
    store.timesheets[0].lockedAt = LOCKED_AT;

    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: 'Checked.',
      }),
    ).toMatchObject({ success: true });
    expect(store.timesheets[0].lockedAt).toBe(LOCKED_AT);
  });

  it('recomputes the row from the segments when asked, on an unlocked month', async () => {
    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: 'Added the 4th.',
        recompute: true,
      }),
    ).toMatchObject({ success: true, recomputed: true });
    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'PENDING',
      shiftCount: 2,
      regularMinutes: 480,
      convertedMinutes: 480,
      computedAt: NOW.toISOString(),
      reopenedAt: NOW.toISOString(),
    });
  });

  it('refuses to recompute a locked month', async () => {
    store.timesheets[0].lockedAt = LOCKED_AT;

    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: 'Added the 4th.',
        recompute: true,
      }),
    ).toEqual({
      success: false,
      error: 'Unlock the month before changing its figures.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('refuses to recompute when another row of the month is locked', async () => {
    store.timesheets.push(
      buildTimesheetRow({
        id: 'other',
        memberId: 'member-2',
        lockedAt: LOCKED_AT,
      }),
    );

    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: 'Added the 4th.',
        recompute: true,
      }),
    ).toMatchObject({ success: false });
  });

  it('requires a member, a reply and a row that is disputed', async () => {
    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        resolutionNote: 'x',
      }),
    ).toEqual({ success: false, error: 'memberId is required.' });
    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: ' ',
      }),
    ).toEqual({ success: false, error: 'Write a reply to the dispute.' });
    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-9',
        resolutionNote: 'x',
      }),
    ).toEqual({
      success: false,
      error: 'This person has no timesheet for this month.',
    });

    store.timesheets[0].confirmation = 'CONFIRMED';

    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: 'x',
      }),
    ).toEqual({
      success: false,
      error: 'Only a disputed timesheet can be resolved.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('timesheet-export', () => {
  beforeEach(() => {
    store.names = { 'member-1': 'An Nguyễn', 'member-2': 'Trần Minh' };
    store.timesheets = [
      buildTimesheetRow({
        id: 'a',
        memberId: 'member-1',
        regularMinutes: 126 * 60,
        holiday2Minutes: 5 * 60,
        convertedMinutes: 136 * 60,
        shiftCount: 19,
        confirmation: 'CONFIRMED',
      }),
      buildTimesheetRow({ id: 'b', memberId: 'member-2' }),
    ];
  });

  it('exports the month as a CSV, an unanswered row included (edge 22)', async () => {
    const result = await callGet(timesheetExport, { month: '2026-11' });
    const lines = (result.csv as string).replace('﻿', '').split('\n');

    expect(result).toMatchObject({
      success: true,
      month: '2026-11',
      fileName: 'timesheet-2026-11.csv',
      rowCount: 2,
      isLocked: false,
    });
    expect(lines[1]).toBe('An Nguyễn,19,126,0,5,136,0,0,0,0,0,0,0,Đã xác nhận');
    expect(lines[2]).toBe('Trần Minh,0,0,0,0,0,0,0,0,0,0,0,0,Chưa xác nhận');
    expect(lines[3]).toBe('Tổng,19,126,0,5,136,0,0,0,0,0,0,0,');
  });

  it('works after the confirmation deadline has passed', async () => {
    vi.setSystemTime(new Date('2026-12-10T09:00:00+07:00'));

    expect(await callGet(timesheetExport, { month: '2026-11' })).toMatchObject({
      success: true,
      rowCount: 2,
    });
  });

  it('says whether the month is locked', async () => {
    store.timesheets[0].lockedAt = LOCKED_AT;

    expect(await callGet(timesheetExport, { month: '2026-11' })).toMatchObject({
      isLocked: true,
    });
  });

  it('defaults to the previous month and refuses a month with no rows', async () => {
    expect(await callGet(timesheetExport)).toMatchObject({ month: '2026-11' });
    expect(await callGet(timesheetExport, { month: '2026-10' })).toEqual({
      success: false,
      error: 'There is no timesheet for this month yet.',
    });
  });
});

describe('timesheet-resolve reopen options', () => {
  beforeEach(() => {
    store.shiftMembers = [buildShiftMember({ memberId: 'member-1' })];
    store.shifts = [buildWorkedShift({ hours: 5 })];
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        regularMinutes: 60,
        confirmation: 'DISPUTED',
        disputeNote: 'Missing the 4th',
      }),
    ];
  });

  it('reopens the row by default: PENDING with the reply on it', async () => {
    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: 'Checked.',
      }),
    ).toMatchObject({ success: true, reopened: true });
    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'PENDING',
      resolutionNote: 'Checked.',
      reopenedAt: NOW.toISOString(),
    });
  });

  it('with reopen false it only replies: the row stays DISPUTED', async () => {
    const result = await callPost(timesheetResolve, {
      month: '2026-11',
      memberId: 'member-1',
      resolutionNote: 'Checked, the 4th was a day off.',
      reopen: false,
    });

    expect(result).toMatchObject({
      success: true,
      reopened: false,
      recomputed: false,
      row: { confirmation: 'DISPUTED' },
    });
    expect(writesNamed('updateMonthlyTimesheet')[0].args.data).toEqual({
      resolutionNote: 'Checked, the 4th was a day off.',
    });
    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'DISPUTED',
      disputeNote: 'Missing the 4th',
      reopenedAt: null,
    });
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      action: 'TIMESHEET_RESOLVE',
      newValue: expect.objectContaining({ confirmation: 'DISPUTED' }),
    });
  });

  it('always reopens a recompute, since the figures changed under the member', async () => {
    expect(
      await callPost(timesheetResolve, {
        month: '2026-11',
        memberId: 'member-1',
        resolutionNote: 'Added the 4th.',
        recompute: true,
        reopen: false,
      }),
    ).toMatchObject({ success: true, recomputed: true, reopened: true });
    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'PENDING',
      regularMinutes: 300,
    });
  });

  it.each(['no', 0, null])(
    'rejects a reopen that is not true or false (%s)',
    async (reopen) => {
      expect(
        await callPost(timesheetResolve, {
          month: '2026-11',
          memberId: 'member-1',
          resolutionNote: 'Checked.',
          reopen,
        }),
      ).toEqual({ success: false, error: 'reopen must be true or false.' });
      expect(fakeClient.mutation).not.toHaveBeenCalled();
    },
  );
});

describe('a reopened timesheet and the confirmation deadline', () => {
  const DAY_FOUR = new Date('2026-12-04T10:00:00+07:00');
  const DAY_FIVE = new Date('2026-12-05T10:00:00+07:00');
  const DAY_SIX = new Date('2026-12-06T10:00:00+07:00');
  const DAY_SEVEN = new Date('2026-12-07T10:00:00+07:00');
  const CLOSED = {
    success: false,
    error: 'The confirmation period for this month has ended.',
  };

  const resolveAsManager = async (body: Record<string, unknown> = {}) => {
    givenAccess(MANAGER_ACCESS);

    return callPost(timesheetResolve, {
      month: '2026-11',
      memberId: 'member-1',
      resolutionNote: 'Checked.',
      ...body,
    });
  };

  const answerAsMember = async (action: string, note?: string) => {
    givenAccess(CS_ACCESS);

    return callPost(timesheetConfirm, { month: '2026-11', action, note });
  };

  beforeEach(() => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        confirmation: 'DISPUTED',
        disputeNote: 'Missing the 4th',
      }),
    ];
  });

  it('a dispute resolved with reopen on day 5: the member confirms on day 6', async () => {
    vi.setSystemTime(DAY_FIVE);
    await resolveAsManager();

    vi.setSystemTime(DAY_SIX);

    expect(await answerAsMember('CONFIRM')).toMatchObject({
      success: true,
      row: { id: 'mine', confirmation: 'CONFIRMED' },
    });
    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'CONFIRMED',
      reopenedAt: null,
    });
  });

  it('lets the member dispute again in the fresh window, and shuts it once they have answered', async () => {
    vi.setSystemTime(DAY_FIVE);
    await resolveAsManager();

    vi.setSystemTime(DAY_SIX);

    expect(
      await answerAsMember('DISPUTE', 'Still missing the 14th'),
    ).toMatchObject({ success: true, row: { confirmation: 'DISPUTED' } });
    expect(store.timesheets[0].resolutionNote).toBeNull();
    expect(store.timesheets[0].reopenedAt).toBeNull();

    vi.setSystemTime(DAY_SEVEN);

    expect(await answerAsMember('CONFIRM')).toEqual(CLOSED);
  });

  it('closes again once a reopened row has been confirmed', async () => {
    vi.setSystemTime(DAY_FIVE);
    await resolveAsManager();
    vi.setSystemTime(DAY_SIX);
    await answerAsMember('CONFIRM');

    vi.setSystemTime(DAY_SEVEN);

    expect(await answerAsMember('DISPUTE', 'Changed my mind')).toEqual(CLOSED);
    expect(store.timesheets[0].confirmation).toBe('CONFIRMED');
  });

  it('a row the member never answered stays closed on day 4', async () => {
    store.timesheets[0] = buildTimesheetRow({
      id: 'mine',
      memberId: 'member-1',
      confirmation: 'PENDING',
    });
    vi.setSystemTime(DAY_FOUR);

    expect(await answerAsMember('CONFIRM')).toEqual(CLOSED);
    expect(store.timesheets[0].confirmation).toBe('PENDING');
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('a reply-only resolve on day 5 does not reopen: confirm is still refused', async () => {
    vi.setSystemTime(DAY_FIVE);
    await resolveAsManager({ reopen: false });

    vi.setSystemTime(DAY_SIX);

    expect(await answerAsMember('CONFIRM')).toEqual(CLOSED);
    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'DISPUTED',
      resolutionNote: 'Checked.',
    });
  });

  it('timesheet-get reports the window open for a reopened row only, after the deadline', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'reopened',
        memberId: 'member-1',
        confirmation: 'PENDING',
        disputeNote: 'Missing the 4th',
        resolutionNote: 'Added the 4th',
        reopenedAt: '2026-12-05T03:00:00.000Z',
      }),
      buildTimesheetRow({
        id: 'noted',
        memberId: 'member-4',
        confirmation: 'PENDING',
        resolutionNote: 'A reply is not a reopen',
      }),
      buildTimesheetRow({
        id: 'unanswered',
        memberId: 'member-2',
        confirmation: 'PENDING',
      }),
      buildTimesheetRow({
        id: 'replied',
        memberId: 'member-3',
        confirmation: 'DISPUTED',
        resolutionNote: 'Checked',
      }),
    ];
    vi.setSystemTime(DAY_FIVE);

    const result = await callGet(timesheetGet, { month: '2026-11' });
    const rows = result.rows as {
      id: string;
      isConfirmationOpen: boolean;
      isReopened: boolean;
    }[];
    const byId = Object.fromEntries(rows.map((row) => [row.id, row]));

    expect(result.isConfirmationOpen).toBe(false);
    expect(byId.reopened).toMatchObject({
      isConfirmationOpen: true,
      isReopened: true,
    });
    expect(byId.noted).toMatchObject({
      isConfirmationOpen: false,
      isReopened: false,
    });
    expect(byId.unanswered).toMatchObject({
      isConfirmationOpen: false,
      isReopened: false,
    });
    expect(byId.replied).toMatchObject({
      isConfirmationOpen: false,
      isReopened: false,
    });
  });

  it('timesheet-get reports every unanswered row open inside the deadline', async () => {
    store.timesheets = [
      buildTimesheetRow({ id: 'unanswered', memberId: 'member-2' }),
    ];
    vi.setSystemTime(new Date('2026-12-03T10:00:00+07:00'));

    const result = await callGet(timesheetGet, { month: '2026-11' });

    expect(
      (result.rows as { isConfirmationOpen: boolean }[])[0].isConfirmationOpen,
    ).toBe(true);
  });

  it('timesheet-get marks the rows of a month still running as not open yet', async () => {
    store.timesheets = [
      buildTimesheetRow({ id: 'running', memberId: 'member-2' }),
    ];
    vi.setSystemTime(new Date('2026-11-08T10:00:00+07:00'));

    const result = await callGet(timesheetGet, { month: '2026-11' });

    expect(result.rows).toEqual([
      expect.objectContaining({
        isConfirmationOpen: false,
        isBeforeConfirmation: true,
      }),
    ]);
  });
});

describe('a recompute that moves the figures under an answered row', () => {
  const DAY_FIVE = new Date('2026-12-05T10:00:00+07:00');
  const DAY_SIX = new Date('2026-12-06T10:00:00+07:00');
  const DAY_SEVEN = new Date('2026-12-07T10:00:00+07:00');
  const CLOSED = {
    success: false,
    error: 'The confirmation period for this month has ended.',
  };

  const recomputeAsManager = async () => {
    givenAccess(MANAGER_ACCESS);

    return callPost(timesheetRecompute, { month: '2026-11' });
  };

  const answerAsMember = async (action: string, note?: string) => {
    givenAccess(CS_ACCESS);

    return callPost(timesheetConfirm, { month: '2026-11', action, note });
  };

  beforeEach(() => {
    store.shiftMembers = [buildShiftMember({ memberId: 'member-1' })];
    // One 5h segment: the row below is stale until it is recomputed.
    store.shifts = [buildWorkedShift({ hours: 5 })];
  });

  it('reopens a confirmed row that never had a dispute: the member confirms again on day 6', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        regularMinutes: 60,
        shiftCount: 1,
        convertedMinutes: 60,
        confirmation: 'CONFIRMED',
      }),
    ];
    vi.setSystemTime(DAY_FIVE);

    await recomputeAsManager();

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'PENDING',
      regularMinutes: 300,
      reopenedAt: DAY_FIVE.toISOString(),
      resolutionNote: null,
    });

    vi.setSystemTime(DAY_SIX);

    expect(await answerAsMember('CONFIRM')).toMatchObject({
      success: true,
      row: { id: 'mine', confirmation: 'CONFIRMED' },
    });
    expect(store.timesheets[0].reopenedAt).toBeNull();
  });

  it('leaves a confirmed row alone when the figures did not move, so it stays closed after the deadline', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        regularMinutes: 300,
        shiftCount: 1,
        convertedMinutes: 300,
        confirmation: 'CONFIRMED',
      }),
    ];
    vi.setSystemTime(DAY_FIVE);

    await recomputeAsManager();

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'CONFIRMED',
      reopenedAt: null,
    });
    expect(
      writesNamed('updateMonthlyTimesheet')[0].args.data,
    ).not.toHaveProperty('confirmation');
    expect(
      writesNamed('updateMonthlyTimesheet')[0].args.data,
    ).not.toHaveProperty('reopenedAt');

    vi.setSystemTime(DAY_SIX);

    expect(await answerAsMember('DISPUTE', 'Changed my mind')).toEqual(CLOSED);
  });

  it('does not reopen a row the member never answered', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        regularMinutes: 60,
        confirmation: 'PENDING',
      }),
    ];
    vi.setSystemTime(DAY_FIVE);

    await recomputeAsManager();

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'PENDING',
      regularMinutes: 300,
      reopenedAt: null,
    });

    vi.setSystemTime(DAY_SIX);

    expect(await answerAsMember('CONFIRM')).toEqual(CLOSED);
  });

  it('leaves a dispute open for the manager to answer, without a reopen', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        regularMinutes: 60,
        confirmation: 'DISPUTED',
        disputeNote: 'Missing the 4th',
      }),
    ];
    vi.setSystemTime(DAY_FIVE);

    await recomputeAsManager();

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'DISPUTED',
      regularMinutes: 300,
      reopenedAt: null,
    });
  });

  it('a resolved then confirmed row is closed again: confirming clears reopenedAt and a later answer is refused', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        regularMinutes: 300,
        shiftCount: 1,
        convertedMinutes: 300,
        confirmation: 'DISPUTED',
        disputeNote: 'Missing the 4th',
      }),
    ];
    vi.setSystemTime(DAY_FIVE);
    givenAccess(MANAGER_ACCESS);
    await callPost(timesheetResolve, {
      month: '2026-11',
      memberId: 'member-1',
      resolutionNote: 'Checked.',
    });

    expect(store.timesheets[0].reopenedAt).toBe(DAY_FIVE.toISOString());

    vi.setSystemTime(DAY_SIX);
    await answerAsMember('CONFIRM');

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'CONFIRMED',
      resolutionNote: 'Checked.',
      reopenedAt: null,
    });

    // The old reply no longer counts as a reopen: a recompute that moves
    // nothing leaves the row closed.
    vi.setSystemTime(DAY_SEVEN);
    await recomputeAsManager();

    expect(store.timesheets[0].confirmation).toBe('CONFIRMED');
    expect(await answerAsMember('DISPUTE', 'Changed my mind')).toEqual(CLOSED);
  });

  it('a recompute that moves the figures after a resolve reopens the row again', async () => {
    store.timesheets = [
      buildTimesheetRow({
        id: 'mine',
        memberId: 'member-1',
        regularMinutes: 60,
        confirmation: 'CONFIRMED',
        resolutionNote: 'Checked.',
      }),
    ];
    vi.setSystemTime(DAY_SEVEN);

    await recomputeAsManager();

    expect(store.timesheets[0]).toMatchObject({
      confirmation: 'PENDING',
      reopenedAt: DAY_SEVEN.toISOString(),
    });
  });
});
