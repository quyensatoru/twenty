import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ShiftRow } from '../../types/shift-row';
import {
  buildShift,
  ictInstant,
  NIGHT_SHIFT_DATE,
  SHIFT_DATE,
} from '../../utils/__tests__/attendance-fixtures';
import { buildRequest } from '../../utils/__tests__/request-fixtures';
import {
  buildTimesheetRow,
  buildWait,
} from '../../utils/__tests__/timesheet-fixtures';
import { computeShiftInstants } from '../../utils/shift-instant.util';
import attendanceAddManual from '../attendance-add-manual';
import attendanceEdit from '../attendance-edit';
import attendanceExport from '../attendance-export';
import attendanceList from '../attendance-list';
import { forbidden } from '../utils/http-response.util';
import { readShiftAccess } from '../utils/read-shift-access.util';
import {
  type AttendanceMutation,
  type AttendanceStore,
  createAttendanceFakeClient,
  emptyAttendanceStore,
} from '../utils/__tests__/attendance-fake-client';
import { buildShiftMember } from '../../utils/__tests__/timesheet-fixtures';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

let store: AttendanceStore;
const recorded: AttendanceMutation[] = [];
const fakeClient = createAttendanceFakeClient(() => store, recorded);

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

// Wednesday after the Tuesday evening shift, so 24:00 is already in the past.
const NOW = new Date('2026-12-09T10:00:00+07:00');
const CHECK_IN = ictInstant('19:02').toISOString();
const MIDNIGHT = ictInstant('00:00', NIGHT_SHIFT_DATE).toISOString();

const buildEveningShift = (overrides: Partial<ShiftRow> = {}): ShiftRow =>
  buildShift({
    id: 'evening-1',
    templateCode: 'SAE-TT-T',
    startTime: '19:00',
    endTime: '24:00',
    ...computeShiftInstants({
      date: SHIFT_DATE,
      startTime: '19:00',
      endTime: '24:00',
    }),
    status: 'AUTO_CLOSED',
    checkInAt: CHECK_IN,
    workingMinutes: 0,
    ...overrides,
  });

const givenAccess = (access: typeof CS_ACCESS) => {
  vi.mocked(readShiftAccess).mockResolvedValue(access as never);
};

const callPost = async (
  route: typeof attendanceEdit | typeof attendanceAddManual,
  body: Record<string, unknown>,
) =>
  (await route.config.handler(
    { body } as never,
    { workspaceMemberId: 'manager-1' } as never,
  )) as Record<string, unknown>;

const callGet = async (
  route: typeof attendanceList | typeof attendanceExport,
  queryStringParameters: Record<string, string> = {},
) =>
  (await route.config.handler(
    { queryStringParameters } as never,
    { workspaceMemberId: 'manager-1' } as never,
  )) as Record<string, unknown>;

const writesNamed = (name: string) =>
  recorded.filter((mutation) => mutation.name === name);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  store = emptyAttendanceStore();
  recorded.length = 0;
  givenAccess(MANAGER_ACCESS);
  vi.mocked(fakeClient.query).mockClear();
  vi.mocked(fakeClient.mutation).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  ['attendance-list', () => callGet(attendanceList), 'READ'],
  [
    'attendance-edit',
    () =>
      callPost(attendanceEdit, { shiftId: 'evening-1', checkOutAt: MIDNIGHT }),
    'MANAGE',
  ],
  [
    'attendance-add-manual',
    () =>
      callPost(attendanceAddManual, {
        memberId: 'member-1',
        shiftTemplateId: 'template-1',
        date: SHIFT_DATE,
        checkInAt: CHECK_IN,
      }),
    'MANAGE',
  ],
  ['attendance-export', () => callGet(attendanceExport), 'MANAGE'],
] as const)('%s access', (_name, call, level) => {
  it(`asks for ${level} access and answers a denial as is, touching no data`, async () => {
    const denial = forbidden('You do not have permission to do this.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await call()).toBe(denial);
    expect(readShiftAccess).toHaveBeenCalledWith(
      { workspaceMemberId: 'manager-1' },
      level,
    );
    expect(fakeClient.query).not.toHaveBeenCalled();
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('attendance-list', () => {
  beforeEach(() => {
    store.names = { 'member-1': 'Trần Minh', 'member-2': 'An Nguyễn' };
    store.shifts = [
      buildShift({
        id: 'completed-1',
        memberId: 'member-1',
        status: 'COMPLETED',
        checkInAt: ictInstant('14:00').toISOString(),
        checkOutAt: ictInstant('19:00').toISOString(),
        workingMinutes: 300,
      }),
      buildShift({
        id: 'late-1',
        memberId: 'member-2',
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('14:11').toISOString(),
        checkInLateMinutes: 11,
      }),
      buildEveningShift({ id: 'closed-1', memberId: 'member-2' }),
      buildShift({ id: 'absent-1', memberId: 'member-1', status: 'ABSENT' }),
      buildShift({
        id: 'edited-1',
        memberId: 'member-1',
        status: 'COMPLETED',
        isManuallyEdited: true,
      }),
      buildShift({ id: 'cancelled-1', status: 'CANCELLED' }),
      buildShift({ id: 'open-1', memberId: null, status: 'OPEN' }),
      buildShift({ id: 'unfilled-1', memberId: null, status: 'UNFILLED' }),
      buildShift({ id: 'last-week-1', date: '2026-11-30' }),
    ];
  });

  const readIds = (result: Record<string, unknown>) =>
    (result.rows as { id: string }[]).map((row) => row.id).sort();

  it('lists the current ICT week of the whole team, with names and counts', async () => {
    const result = await callGet(attendanceList);

    expect(result).toMatchObject({
      success: true,
      fromDate: '2026-12-07',
      toDate: '2026-12-13',
      filter: 'ALL',
      counts: { ALL: 5, LATE: 1, MISSED_PUNCH: 1, ABSENT: 1, MANUAL: 1 },
    });
    expect(readIds(result)).toEqual([
      'absent-1',
      'closed-1',
      'completed-1',
      'edited-1',
      'late-1',
    ]);
    expect(result.rows).toContainEqual(
      expect.objectContaining({ id: 'late-1', memberName: 'An Nguyễn' }),
    );
  });

  it('never selects pay or cancel detail, the fields every role shares', async () => {
    await callGet(attendanceList);

    const shiftQuery = vi
      .mocked(fakeClient.query)
      .mock.calls.map(([request]) => request)
      .find((request) => 'shifts' in request) as {
      shifts: { edges: { node: Record<string, boolean> } };
    };

    expect(Object.keys(shiftQuery.shifts.edges.node)).toEqual(
      expect.arrayContaining(['checkInAt', 'workingMinutes', 'handoverNote']),
    );
    expect(shiftQuery.shifts.edges.node).not.toHaveProperty('rateMultiplier');
    expect(shiftQuery.shifts.edges.node).not.toHaveProperty('cancelReason');
    expect(shiftQuery.shifts.edges.node).not.toHaveProperty('cancelCategory');
  });

  it.each([
    ['LATE', ['late-1']],
    ['MISSED_PUNCH', ['closed-1']],
    ['ABSENT', ['absent-1']],
    ['MANUAL', ['edited-1']],
  ])('filters %s', async (filter, ids) => {
    const result = await callGet(attendanceList, { filter });

    expect(readIds(result)).toEqual(ids);
    expect(result.counts).toMatchObject({ ALL: 5 });
  });

  it('filters by member and by shift template', async () => {
    store.shifts[0].shiftTemplateId = 'template-9';

    expect(
      readIds(await callGet(attendanceList, { memberId: 'member-2' })),
    ).toEqual(['closed-1', 'late-1']);
    expect(
      readIds(await callGet(attendanceList, { shiftTemplateId: 'template-9' })),
    ).toEqual(['completed-1']);
  });

  it('reads an explicit range, a legacy row included by its date', async () => {
    store.shifts.push(
      buildShift({
        id: 'legacy-1',
        date: '2026-10-05',
        status: 'COMPLETED',
        startsAt: null,
        endsAt: null,
      }),
    );

    const result = await callGet(attendanceList, {
      fromDate: '2026-10-01',
      toDate: '2026-10-31',
    });

    expect(readIds(result)).toEqual(['legacy-1']);
    expect(result.rows).toContainEqual(
      expect.objectContaining({ id: 'legacy-1', isEditable: false }),
    );
  });

  it('shows a CS the same rows read-only, with no way to edit (AC-2)', async () => {
    givenAccess(CS_ACCESS);

    const result = await callGet(attendanceList);

    expect(result).toMatchObject({ success: true, canManage: false });
    expect(readIds(result)).toHaveLength(5);
    expect(
      (result.rows as { isEditable: boolean }[]).every(
        (row) => !row.isEditable,
      ),
    ).toBe(true);
  });

  it('lets a manager edit the rows of an open month, not those of a locked one', async () => {
    store.timesheets = [
      buildTimesheetRow({
        month: '2026-11',
        lockedAt: '2026-12-02T01:00:00.000Z',
      }),
    ];
    store.shifts.push(
      buildShift({ id: 'november-1', date: '2026-11-30', status: 'COMPLETED' }),
    );

    const result = await callGet(attendanceList, {
      fromDate: '2026-11-29',
      toDate: '2026-12-09',
    });
    const editableById = Object.fromEntries(
      (result.rows as { id: string; isEditable: boolean }[]).map((row) => [
        row.id,
        row.isEditable,
      ]),
    );

    expect(result).toMatchObject({
      canManage: true,
      lockedMonths: ['2026-11'],
    });
    expect(editableById['november-1']).toBe(false);
    expect(editableById['completed-1']).toBe(true);
  });

  it.each([
    [{ fromDate: '2026-12-01' }, 'fromDate and toDate are required together.'],
    [
      { fromDate: '2026-12-01', toDate: '2026-02-31' },
      'fromDate and toDate must be dates in the form YYYY-MM-DD.',
    ],
    [
      { fromDate: '2026-12-09', toDate: '2026-12-01' },
      'fromDate must not be after toDate.',
    ],
    [
      { fromDate: '2026-01-01', toDate: '2026-12-31' },
      'The date range can be at most {maximumDays} days.',
    ],
    [
      { filter: 'NOPE' },
      'filter must be ALL, LATE, MISSED_PUNCH, ABSENT or MANUAL.',
    ],
  ])('rejects the query %j', async (query, error) => {
    expect(await callGet(attendanceList, query)).toMatchObject({
      success: false,
      error,
    });
  });
});

describe('attendance-list extras for the screen', () => {
  const fixRequest = buildRequest({
    id: 'fix-1',
    requestType: 'ATTENDANCE_FIX',
    status: 'PENDING',
    requesterId: 'member-2',
    shiftId: 'evening-1',
    proposedCheckOutAt: MIDNIGHT,
    reason: 'Đóng tab nhầm',
    createdAt: '2026-12-09T01:14:00.000Z',
  });
  const onToday = (startTime: string, endTime: string) =>
    computeShiftInstants({ date: NIGHT_SHIFT_DATE, startTime, endTime });

  beforeEach(() => {
    store.names = {
      'member-1': 'Trần Minh',
      'member-2': 'An Nguyễn',
      'member-3': 'Linh LT1',
    };
    store.shiftMembers = [
      buildShiftMember({ id: 'row-1', memberId: 'member-1' }),
      buildShiftMember({ id: 'row-2', memberId: 'member-2' }),
      buildShiftMember({ id: 'row-3', memberId: 'member-3', isActive: false }),
    ];
    store.shifts = [
      buildEveningShift({ memberId: 'member-2' }),
      buildShift({
        id: 'morning-today',
        date: NIGHT_SHIFT_DATE,
        startTime: '09:00',
        endTime: '14:00',
        ...onToday('09:00', '14:00'),
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('09:11', NIGHT_SHIFT_DATE).toISOString(),
        checkInLateMinutes: 11,
        memberId: 'member-1',
      }),
      buildShift({
        id: 'afternoon-a',
        date: NIGHT_SHIFT_DATE,
        ...onToday('14:00', '19:00'),
        memberId: 'member-1',
      }),
      buildShift({
        id: 'afternoon-b',
        date: NIGHT_SHIFT_DATE,
        ...onToday('14:00', '19:00'),
        memberId: 'member-2',
      }),
    ];
    store.requests = [fixRequest];
  });

  it('carries the pending fix with the minutes it would count (AC-15)', async () => {
    const result = await callGet(attendanceList);

    expect(result.pendingFixes).toEqual([
      {
        requestId: 'fix-1',
        shiftId: 'evening-1',
        requesterId: 'member-2',
        proposedCheckInAt: null,
        proposedCheckOutAt: MIDNIGHT,
        proposedWorkingMinutes: 300,
        reason: 'Đóng tab nhầm',
        createdAt: '2026-12-09T01:14:00.000Z',
      },
    ]);
  });

  it("hides the reason of someone else's fix from a CS", async () => {
    givenAccess(CS_ACCESS);

    const result = await callGet(attendanceList);

    expect(result.pendingFixes).toEqual([
      expect.objectContaining({ requestId: 'fix-1', reason: null }),
    ]);
  });

  it('lists who is on duty, both CS of the next slot, members and templates', async () => {
    store.shiftTemplates = [];

    const result = await callGet(attendanceList);

    expect(result.onDuty).toEqual([
      expect.objectContaining({
        shiftId: 'morning-today',
        memberName: 'Trần Minh',
        lateMinutes: 11,
      }),
    ]);
    expect(
      (result.nextShifts as { shiftId: string }[]).map(
        (entry) => entry.shiftId,
      ),
    ).toEqual(['afternoon-a', 'afternoon-b']);
    expect(result.members).toEqual([
      { memberId: 'member-2', memberName: 'An Nguyễn' },
      { memberId: 'member-1', memberName: 'Trần Minh' },
    ]);
    expect(result.autoCloseAfterMinutes).toBe(60);
  });

  describe('?shiftId= (the drawer)', () => {
    beforeEach(() => {
      store.activityLogs = [
        {
          id: 'log-2',
          createdAt: '2026-12-08T18:00:00.000Z',
          action: 'AUTO_CLOSE',
          entity: 'shift',
          entityId: 'evening-1',
          actorMemberId: null,
          oldValue: { status: 'IN_PROGRESS' },
          newValue: { status: 'AUTO_CLOSED' },
        },
        {
          id: 'log-1',
          createdAt: '2026-12-08T12:02:00.000Z',
          action: 'CHECK_IN',
          entity: 'shift',
          entityId: 'evening-1',
          actorMemberId: 'member-2',
          oldValue: null,
          newValue: null,
        },
        {
          id: 'log-3',
          createdAt: '2026-12-09T01:14:00.000Z',
          action: 'REQUEST_CREATE',
          entity: 'shiftRequest',
          entityId: 'fix-1',
          actorMemberId: 'member-2',
          oldValue: null,
          newValue: { type: 'ATTENDANCE_FIX' },
        },
        {
          id: 'log-other',
          createdAt: '2026-12-08T12:00:00.000Z',
          action: 'CHECK_IN',
          entity: 'shift',
          entityId: 'morning-today',
          actorMemberId: 'member-1',
          oldValue: null,
          newValue: null,
        },
      ];
      store.waits = [
        buildWait({
          id: 'wait-late',
          customerMessageAt: ictInstant('23:40').toISOString(),
          endedAt: ictInstant('23:52').toISOString(),
          shiftIds: ['evening-1'],
        }),
        buildWait({
          id: 'wait-early',
          customerMessageAt: ictInstant('20:00').toISOString(),
          endedAt: ictInstant('20:03').toISOString(),
          shiftIds: ['evening-1'],
        }),
        buildWait({
          id: 'wait-closed',
          customerMessageAt: ictInstant('23:50').toISOString(),
          endedAt: ictInstant('23:58').toISOString(),
          endedBy: 'CLOSED',
          shiftIds: ['evening-1'],
        }),
      ];
    });

    it('answers the record, its pending fix, its history in order and the last Crisp reply', async () => {
      const result = await callGet(attendanceList, { shiftId: 'evening-1' });

      expect(result).toMatchObject({
        success: true,
        record: {
          id: 'evening-1',
          memberName: 'An Nguyễn',
          status: 'AUTO_CLOSED',
          isEditable: true,
        },
        pendingFix: { requestId: 'fix-1', proposedWorkingMinutes: 300 },
        lastCrispReplyAt: ictInstant('23:52').toISOString(),
        autoCloseAfterMinutes: 60,
      });
      expect(
        (result.history as { id: string; actorName: string | null }[]).map(
          (entry) => [entry.id, entry.actorName],
        ),
      ).toEqual([
        ['log-1', 'An Nguyễn'],
        ['log-2', null],
        ['log-3', 'An Nguyễn'],
      ]);

      const shiftQuery = vi
        .mocked(fakeClient.query)
        .mock.calls.map(([request]) => request)
        .find((request) => 'shifts' in request) as {
        shifts: { edges: { node: Record<string, boolean> } };
      };

      expect(shiftQuery.shifts.edges.node).not.toHaveProperty('rateMultiplier');
      expect(shiftQuery.shifts.edges.node).not.toHaveProperty('cancelReason');
    });

    it('is read-only for a CS and in a locked month', async () => {
      givenAccess(CS_ACCESS);

      expect(
        await callGet(attendanceList, { shiftId: 'evening-1' }),
      ).toMatchObject({ record: { isEditable: false } });

      givenAccess(MANAGER_ACCESS);
      store.timesheets = [
        buildTimesheetRow({
          month: '2026-12',
          lockedAt: '2026-12-09T01:00:00.000Z',
        }),
      ];

      expect(
        await callGet(attendanceList, { shiftId: 'evening-1' }),
      ).toMatchObject({ record: { isEditable: false } });
    });

    it('keeps the history of a CS to who did what, without its old and new values', async () => {
      expect(
        await callGet(attendanceList, { shiftId: 'evening-1' }),
      ).toMatchObject({
        history: [
          { id: 'log-1' },
          { id: 'log-2', newValue: { status: 'AUTO_CLOSED' } },
          { id: 'log-3', newValue: { type: 'ATTENDANCE_FIX' } },
        ],
      });

      givenAccess(CS_ACCESS);

      const result = await callGet(attendanceList, { shiftId: 'evening-1' });

      expect(result.history).toEqual([
        expect.objectContaining({
          id: 'log-1',
          actorName: 'An Nguyễn',
          oldValue: null,
          newValue: null,
        }),
        expect.objectContaining({
          id: 'log-2',
          oldValue: null,
          newValue: null,
        }),
        expect.objectContaining({
          id: 'log-3',
          oldValue: null,
          newValue: null,
        }),
      ]);
    });

    it('refuses an unknown or unassigned shift', async () => {
      expect(await callGet(attendanceList, { shiftId: 'nope' })).toEqual({
        success: false,
        error: 'Shift not found.',
      });
    });
  });
});

describe('attendance-edit', () => {
  beforeEach(() => {
    store.shifts = [buildEveningShift({ status: 'IN_PROGRESS' })];
  });

  it('sets a missing 24:00 check-out: 5h, completed, hand edited, logged old to new (AC-3, AC-15)', async () => {
    const result = await callPost(attendanceEdit, {
      shiftId: 'evening-1',
      checkOutAt: '2026-12-09T00:00:00+07:00',
    });

    expect(result).toMatchObject({
      success: true,
      shift: {
        id: 'evening-1',
        status: 'COMPLETED',
        workingMinutes: 300,
        checkInAt: CHECK_IN,
        checkOutAt: MIDNIGHT,
        isManuallyEdited: true,
        attendanceSource: 'MANUAL',
      },
    });
    expect(writesNamed('createShiftActivityLog')).toMatchObject([
      {
        args: {
          data: {
            actorMemberId: 'manager-1',
            action: 'ATTENDANCE_EDIT',
            entity: 'shift',
            entityId: 'evening-1',
            oldValue: {
              checkOutAt: null,
              status: 'IN_PROGRESS',
              isManuallyEdited: false,
            },
            newValue: {
              checkOutAt: MIDNIGHT,
              status: 'COMPLETED',
              workingMinutes: 300,
            },
          },
        },
      },
    ]);
  });

  it('closes an auto-closed row with 0 minutes once the check-out is set (AC-14)', async () => {
    store.shifts = [buildEveningShift()];

    expect(
      await callPost(attendanceEdit, {
        shiftId: 'evening-1',
        checkOutAt: MIDNIGHT,
      }),
    ).toMatchObject({
      success: true,
      shift: { status: 'COMPLETED', workingMinutes: 300 },
    });
  });

  it('keeps an omitted punch and clears one sent as null', async () => {
    store.shifts = [
      buildEveningShift({
        status: 'COMPLETED',
        checkOutAt: MIDNIGHT,
        workingMinutes: 300,
      }),
    ];

    const result = await callPost(attendanceEdit, {
      shiftId: 'evening-1',
      checkOutAt: null,
    });

    expect(result).toMatchObject({
      success: true,
      shift: { checkInAt: CHECK_IN, checkOutAt: null, status: 'IN_PROGRESS' },
    });
  });

  it('does not recompute the monthly timesheet', async () => {
    await callPost(attendanceEdit, {
      shiftId: 'evening-1',
      checkOutAt: MIDNIGHT,
    });

    expect(
      recorded.filter((mutation) => /Timesheet$/.test(mutation.name)),
    ).toEqual([]);
  });

  it('refuses a shift of a locked month, writing nothing', async () => {
    store.timesheets = [
      buildTimesheetRow({
        month: '2026-12',
        lockedAt: '2026-12-09T01:00:00.000Z',
      }),
    ];

    expect(
      await callPost(attendanceEdit, {
        shiftId: 'evening-1',
        checkOutAt: MIDNIGHT,
      }),
    ).toEqual({
      success: false,
      error: 'This month is locked. Unlock it before changing attendance.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  describe('a shift on the last evening of a month, checked out on the 1st', () => {
    beforeEach(() => {
      store.shifts = [
        buildEveningShift({
          date: '2026-11-30',
          ...computeShiftInstants({
            date: '2026-11-30',
            startTime: '19:00',
            endTime: '24:00',
          }),
          checkInAt: ictInstant('19:02', '2026-11-30').toISOString(),
        }),
      ];
    });

    const editToFirstOfDecember = () =>
      callPost(attendanceEdit, {
        shiftId: 'evening-1',
        checkOutAt: '2026-12-01T00:00:00+07:00',
      });

    it('is refused when only its own month, November, is locked', async () => {
      store.timesheets = [
        buildTimesheetRow({
          month: '2026-11',
          lockedAt: '2026-12-02T01:00:00.000Z',
        }),
      ];

      expect(await editToFirstOfDecember()).toEqual({
        success: false,
        error: 'This month is locked. Unlock it before changing attendance.',
      });
      expect(fakeClient.mutation).not.toHaveBeenCalled();
    });

    it('is allowed when only the month of the punch, December, is locked', async () => {
      store.timesheets = [
        buildTimesheetRow({
          month: '2026-12',
          lockedAt: '2026-12-09T01:00:00.000Z',
        }),
      ];

      expect(await editToFirstOfDecember()).toMatchObject({
        success: true,
        shift: { workingMinutes: 300 },
      });
    });
  });

  it('refuses a legacy row without instants', async () => {
    store.shifts = [
      buildEveningShift({ startsAt: null, endsAt: null, status: 'COMPLETED' }),
    ];

    expect(
      await callPost(attendanceEdit, {
        shiftId: 'evening-1',
        checkOutAt: MIDNIGHT,
      }),
    ).toEqual({
      success: false,
      error:
        'This shift has no scheduled start and end time, so attendance cannot be recorded.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it.each([
    ['CANCELLED', 'member-1'],
    ['OPEN', null],
    ['UNFILLED', null],
  ])('refuses a %s row', async (status, memberId) => {
    store.shifts = [buildEveningShift({ status, memberId })];

    expect(
      await callPost(attendanceEdit, {
        shiftId: 'evening-1',
        checkOutAt: MIDNIGHT,
      }),
    ).toEqual({
      success: false,
      error: 'A cancelled or unassigned shift has no attendance to edit.',
    });
  });

  it.each([
    [{}, 'shiftId is required.'],
    [{ shiftId: 'missing', checkOutAt: MIDNIGHT }, 'Shift not found.'],
    [
      { shiftId: 'evening-1', checkOutAt: '2026-12-09T00:00:00' },
      '{field} must be a date and time with a time zone, like 2026-12-08T19:02:00+07:00.',
    ],
    [
      { shiftId: 'evening-1', checkInAt: 42 },
      '{field} must be a date and time with a time zone, like 2026-12-08T19:02:00+07:00.',
    ],
    [
      { shiftId: 'evening-1', checkOutAt: ictInstant('19:01').toISOString() },
      'The check-out must be after the check-in.',
    ],
    [
      { shiftId: 'evening-1', checkOutAt: '2026-12-09T18:00:00+07:00' },
      'A check-in or check-out cannot be in the future.',
    ],
    [
      { shiftId: 'evening-1', checkInAt: null, checkOutAt: MIDNIGHT },
      'A check-out needs a check-in.',
    ],
    [
      { shiftId: 'evening-1', checkInAt: CHECK_IN },
      'There is nothing to change.',
    ],
  ])('rejects %j', async (body, error) => {
    expect(await callPost(attendanceEdit, body)).toMatchObject({
      success: false,
      error,
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('attendance-add-manual', () => {
  const template = {
    id: 'template-1',
    name: 'Ca tối',
    code: 'SAE-TT-T',
    startTime: '19:00',
    endTime: '24:00',
    dayKind: 'WEEKDAY',
    earlyCheckInMinutes: null,
    lateCheckOutMinutes: null,
    salaryPerHour: null,
    color: null,
    isActive: true,
    headcount: 2,
    isRequired: true,
    fixedMemberIds: [],
    allowedMemberIds: [],
    minHours: null,
    maxHours: null,
  };
  const body = {
    memberId: 'member-1',
    shiftTemplateId: 'template-1',
    date: SHIFT_DATE,
    checkInAt: CHECK_IN,
    checkOutAt: MIDNIGHT,
  };

  beforeEach(() => {
    store.shiftTemplates = [template];
    store.shiftMembers = [buildShiftMember()];
  });

  it('creates a completed, hand-made record on the template window and logs it', async () => {
    const result = await callPost(attendanceAddManual, body);

    expect(result).toMatchObject({
      success: true,
      shift: {
        memberId: 'member-1',
        date: SHIFT_DATE,
        templateCode: 'SAE-TT-T',
        startTime: '19:00',
        endTime: '24:00',
        source: 'MANAGER',
        status: 'COMPLETED',
        workingMinutes: 300,
        checkInAt: CHECK_IN,
        checkOutAt: MIDNIGHT,
        isManuallyEdited: true,
        attendanceSource: 'MANUAL',
        shiftTemplateId: 'template-1',
      },
    });
    expect(writesNamed('createShiftActivityLog')).toMatchObject([
      {
        args: {
          data: {
            actorMemberId: 'manager-1',
            action: 'ATTENDANCE_ADD',
            entity: 'shift',
            newValue: { memberId: 'member-1', status: 'COMPLETED' },
          },
        },
      },
    ]);
  });

  it('leaves the shift in progress when the check-out is not known yet', async () => {
    expect(
      await callPost(attendanceAddManual, { ...body, checkOutAt: undefined }),
    ).toMatchObject({
      success: true,
      shift: { status: 'IN_PROGRESS', checkOutAt: null, workingMinutes: null },
    });
  });

  it('carries the holiday multiplier of the date', async () => {
    store.specialDays = [
      {
        id: 'holiday-1',
        name: 'Holiday',
        kind: 'SPECIFIC',
        month: null,
        day: null,
        date: SHIFT_DATE,
        multiplier: 2,
        isActive: true,
      },
    ];

    expect(await callPost(attendanceAddManual, body)).toMatchObject({
      success: true,
      shift: { rateMultiplier: 2 },
    });
  });

  it('refuses a date of a locked month, writing nothing', async () => {
    store.timesheets = [
      buildTimesheetRow({
        month: '2026-12',
        lockedAt: '2026-12-09T01:00:00.000Z',
      }),
    ];

    expect(await callPost(attendanceAddManual, body)).toEqual({
      success: false,
      error: 'This month is locked. Unlock it before changing attendance.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('refuses a second record of the same person, shift and day', async () => {
    store.shifts = [
      buildShift({ id: 'existing-1', shiftTemplateId: 'template-1' }),
    ];

    expect(await callPost(attendanceAddManual, body)).toEqual({
      success: false,
      error:
        'This person already has this shift on that day. Edit the existing record instead.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('accepts the slot of a cancelled row or of another person', async () => {
    store.shifts = [
      buildShift({
        id: 'cancelled-1',
        shiftTemplateId: 'template-1',
        status: 'CANCELLED',
      }),
      buildShift({
        id: 'other-1',
        shiftTemplateId: 'template-1',
        memberId: 'member-2',
      }),
    ];

    expect(await callPost(attendanceAddManual, body)).toMatchObject({
      success: true,
    });
  });

  it('refuses a person who is not a CS Shift member', async () => {
    store.shiftMembers = [];

    expect(await callPost(attendanceAddManual, body)).toEqual({
      success: false,
      error: 'This person is not a CS Shift member.',
    });
  });

  it('refuses an unknown template', async () => {
    store.shiftTemplates = [];

    expect(await callPost(attendanceAddManual, body)).toEqual({
      success: false,
      error: 'Shift template not found.',
    });
  });

  describe('hours', () => {
    beforeEach(() => {
      store.shiftTemplates = [
        {
          ...template,
          id: 'template-1',
          startTime: '00:00',
          endTime: '05:00',
          minHours: 1,
          maxHours: 5,
        },
      ];
    });

    it('runs a variable-length template for the given whole hours', async () => {
      expect(
        await callPost(attendanceAddManual, {
          ...body,
          date: NIGHT_SHIFT_DATE,
          hours: 3,
          checkInAt: ictInstant('00:01', NIGHT_SHIFT_DATE).toISOString(),
          checkOutAt: ictInstant('03:00', NIGHT_SHIFT_DATE).toISOString(),
        }),
      ).toMatchObject({
        success: true,
        shift: { startTime: '00:00', endTime: '03:00', workingMinutes: 180 },
      });
    });

    it('refuses hours outside the template range', async () => {
      expect(
        await callPost(attendanceAddManual, {
          ...body,
          date: NIGHT_SHIFT_DATE,
          hours: 6,
        }),
      ).toMatchObject({
        success: false,
        error:
          'Hours for {template} on {date} must be a whole number from {minimumHours} to {maximumHours}.',
        values: { minimumHours: 1, maximumHours: 5 },
      });
    });

    it('refuses hours on a fixed-length template', async () => {
      store.shiftTemplates = [template];

      expect(
        await callPost(attendanceAddManual, { ...body, hours: 3 }),
      ).toMatchObject({
        success: false,
        error: '{template} on {date} has a fixed length.',
      });
    });
  });

  it.each([
    [{ memberId: undefined }, 'memberId is required.'],
    [{ shiftTemplateId: '' }, 'shiftTemplateId is required.'],
    [{ date: '2026-02-31' }, 'date must be a date in the form YYYY-MM-DD.'],
    [{ hours: 'three' }, 'hours must be a number.'],
    [{ checkInAt: undefined }, 'checkInAt is required.'],
    [{ checkInAt: null }, 'checkInAt is required.'],
    [
      { checkOutAt: ictInstant('19:00').toISOString() },
      'The check-out must be after the check-in.',
    ],
    [
      { checkOutAt: '2026-12-10T00:00:00+07:00' },
      'A check-in or check-out cannot be in the future.',
    ],
  ])('rejects the body change %j', async (change, error) => {
    expect(
      await callPost(attendanceAddManual, { ...body, ...change }),
    ).toMatchObject({ success: false, error });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('attendance-export', () => {
  beforeEach(() => {
    store.names = { 'member-1': 'Trần Minh', 'member-2': '=HYPERLINK("x")' };
    store.shifts = [
      buildShift({
        id: 'completed-1',
        memberId: 'member-1',
        status: 'COMPLETED',
        checkInAt: ictInstant('14:11').toISOString(),
        checkOutAt: ictInstant('19:00').toISOString(),
        checkInLateMinutes: 11,
        workingMinutes: 300,
        attendanceSource: 'CRM',
      }),
      buildEveningShift({
        id: 'closed-1',
        memberId: 'member-2',
        attendanceSource: 'MATTERMOST',
      }),
      buildShift({ id: 'cancelled-1', status: 'CANCELLED' }),
    ];
  });

  it('exports the rows of the table as a quoted CSV with a BOM', async () => {
    const result = await callGet(attendanceExport);
    const lines = (result.csv as string).replace('﻿', '').trimEnd().split('\n');

    expect(result).toMatchObject({
      success: true,
      fileName: 'attendance-2026-12-07-2026-12-13.csv',
      rowCount: 2,
    });
    expect((result.csv as string).startsWith('﻿')).toBe(true);
    expect(lines).toEqual([
      'Ngày,Ca,CS,Check-in,Check-out,Giờ tính công,Vào muộn (phút),Trạng thái,Nguồn,Sửa tay',
      '2026-12-08,SAE-TT-C,Trần Minh,2026-12-08 14:11,2026-12-08 19:00,5,11,Hoàn thành,CRM,',
      '2026-12-08,SAE-TT-T,"\'=HYPERLINK(""x"")",2026-12-08 19:02,,0,,Quên check-out,Mattermost,',
    ]);
  });

  it('applies the same filter as the table', async () => {
    const result = await callGet(attendanceExport, { filter: 'LATE' });

    expect(result).toMatchObject({
      success: true,
      rowCount: 1,
      filter: 'LATE',
    });
  });

  it('answers an empty range as an error, not an empty file', async () => {
    expect(await callGet(attendanceExport, { filter: 'MANUAL' })).toEqual({
      success: false,
      error: 'There is no attendance to export for this range.',
    });
  });

  it('rejects a bad query like the list does', async () => {
    expect(await callGet(attendanceExport, { filter: 'NOPE' })).toMatchObject({
      success: false,
      error: 'filter must be ALL, LATE, MISSED_PUNCH, ABSENT or MANUAL.',
    });
  });
});
