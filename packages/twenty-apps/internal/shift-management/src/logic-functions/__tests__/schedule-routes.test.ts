import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ScheduleOverview } from '../../types/schedule-overview';
import { type ShiftRow } from '../../types/shift-row';
import { type ShiftTemplateRow } from '../../types/shift-template-row';
import { buildShift } from '../../utils/__tests__/attendance-fixtures';
import {
  CHIEU,
  DEM_THEM,
  ictInstant,
  NOW,
  OT_TEMPLATE,
  SATURDAY,
  SUNDAY,
  THURSDAY,
  TOI,
  WEEK_START,
  WEEKEND_SANG_SOM,
  WEEKEND_TOI_MUON,
} from '../../utils/__tests__/schedule-fixtures';
import {
  buildShiftMember,
  buildTimesheetRow,
} from '../../utils/__tests__/timesheet-fixtures';
import { type ScheduleTemplate } from '../../utils/build-schedule-grid.util';
import { computeShiftInstants } from '../../utils/shift-instant.util';
import cancelSeen from '../cancel-seen';
import scheduleAddOt from '../schedule-add-ot';
import scheduleAssign from '../schedule-assign';
import scheduleGet from '../schedule-get';
import scheduleRemind from '../schedule-remind';
import {
  createScheduleFakeClient,
  emptyScheduleStore,
  type ScheduleMutation,
  type ScheduleStore,
} from '../utils/__tests__/schedule-fake-client';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

let store: ScheduleStore;
const recorded: ScheduleMutation[] = [];
const fakeClient = createScheduleFakeClient(() => store, recorded);

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
// The caller is whoever the context names; the role comes from the store's
// shiftMember rows through the real guard.
vi.mock('../utils/read-actor.util', () => ({
  readActor: vi.fn(async (workspaceMemberId: string | null) => ({
    workspaceMemberId,
    permissionFlags: [],
  })),
}));

const MANAGER = 'boss';

const toTemplateRow = (template: ScheduleTemplate): ShiftTemplateRow => ({
  ...template,
  earlyCheckInMinutes: null,
  lateCheckOutMinutes: null,
  salaryPerHour: null,
  color: null,
  fixedMemberIds: [],
});

const row = ({
  template,
  date,
  ...overrides
}: {
  template: ScheduleTemplate;
  date: string;
} & Partial<ShiftRow>): ShiftRow =>
  buildShift({
    id: `${template.id}-${date}-${overrides.memberId ?? 'huong'}`,
    name: `${template.code} ${date}`,
    date,
    templateCode: template.code,
    templateName: template.name,
    shiftTemplateId: template.id,
    startTime: overrides.startTime ?? template.startTime,
    endTime: overrides.endTime ?? template.endTime,
    ...computeShiftInstants({
      date,
      startTime: overrides.startTime ?? template.startTime,
      endTime: overrides.endTime ?? template.endTime,
    }),
    memberId: 'huong',
    ...overrides,
  });

// AC-10: Vy dropped Saturday 20:00–24:00 (saved 29/11) on 03/12 at 13:40.
const DROPPED_ID = 'dropped-saturday';
const dropped = () =>
  row({
    id: DROPPED_ID,
    template: WEEKEND_TOI_MUON,
    date: SATURDAY,
    memberId: 'vy',
    source: 'SELF',
    status: 'CANCELLED',
    savedAt: ictInstant('2026-11-29', '10:00'),
    cancelledAt: ictInstant(THURSDAY, '13:40'),
    cancelledById: 'vy',
    isLateCancel: true,
  });

const callAs = async (
  callerId: string,
  route:
    | typeof scheduleGet
    | typeof scheduleAssign
    | typeof scheduleAddOt
    | typeof scheduleRemind
    | typeof cancelSeen,
  payload: {
    body?: Record<string, unknown>;
    queryStringParameters?: Record<string, string>;
  } = {},
) =>
  (await route.config.handler(
    payload as never,
    { workspaceMemberId: callerId } as never,
  )) as Record<string, unknown>;

const writesNamed = (name: string) =>
  recorded.filter((mutation) => mutation.name === name);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  store = emptyScheduleStore();
  recorded.length = 0;
  store.names = {
    huong: 'Hương ND',
    vy: 'Vy NMK',
    linh: 'Linh LT1',
    xuan: 'Xuân PNT',
    boss: 'Quản Lý',
  };
  store.shiftMembers = [
    buildShiftMember({
      id: 'sm-boss',
      memberId: MANAGER,
      memberRole: 'MANAGER',
    }),
    buildShiftMember({ id: 'sm-huong', memberId: 'huong' }),
    buildShiftMember({ id: 'sm-vy', memberId: 'vy' }),
    buildShiftMember({ id: 'sm-linh', memberId: 'linh' }),
    buildShiftMember({ id: 'sm-xuan', memberId: 'xuan' }),
  ];
  store.shiftTemplates = [
    CHIEU,
    TOI,
    DEM_THEM,
    WEEKEND_SANG_SOM,
    WEEKEND_TOI_MUON,
    OT_TEMPLATE,
  ].map(toTemplateRow);
  store.shifts = [
    row({
      template: CHIEU,
      date: THURSDAY,
      status: 'IN_PROGRESS',
      checkInAt: ictInstant(THURSDAY, '14:11'),
      checkInLateMinutes: 11,
    }),
    row({ template: TOI, date: THURSDAY, memberId: 'vy' }),
    row({ template: TOI, date: THURSDAY, memberId: 'linh' }),
    row({ template: WEEKEND_SANG_SOM, date: SATURDAY, memberId: 'xuan' }),
    dropped(),
  ];
  store.submissions = [
    {
      id: 'submission-1',
      weekStart: '2026-12-07',
      memberId: 'huong',
      firstSubmittedAt: ictInstant(THURSDAY, '09:00'),
      lastSubmittedAt: ictInstant(THURSDAY, '09:00'),
    },
  ];
  vi.mocked(fakeClient.query).mockClear();
  vi.mocked(fakeClient.mutation).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  ['schedule-assign', scheduleAssign],
  ['schedule-add-ot', scheduleAddOt],
  ['schedule-remind', scheduleRemind],
  ['cancel-seen', cancelSeen],
] as const)('%s', (_name, route) => {
  it('answers a CS caller with a 403 and writes nothing', async () => {
    const result = await callAs('huong', route, {
      body: { shiftId: DROPPED_ID, mode: 'NOT_SUBMITTED' },
    });

    expect(result).toEqual({
      __twentyHttpResponse: true,
      status: 403,
      body: { success: false, error: 'You do not have permission to do this.' },
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });
});

describe('schedule-get', () => {
  it('answers someone outside CS Shift with a 403', async () => {
    expect(await callAs('stranger', scheduleGet)).toMatchObject({
      status: 403,
    });
  });

  it('gives a manager the week with what needs acting on', async () => {
    const result = (await callAs(MANAGER, scheduleGet, {
      queryStringParameters: { weekStart: WEEK_START },
    })) as ScheduleOverview & { success: boolean };

    expect(result).toMatchObject({
      success: true,
      mode: 'WEEK',
      weekStart: WEEK_START,
      today: THURSDAY,
      canManage: true,
      minWeeklyHours: 29,
      registration: {
        weekStart: '2026-12-07',
        deadline: ictInstant(SUNDAY, '23:59'),
        submittedCount: 1,
        memberCount: 4,
      },
      incidents: { total: 1, late: 1, forgotCheckOut: 0, absent: 0 },
    });
    expect(result.onDuty).toEqual([
      expect.objectContaining({
        memberName: 'Hương ND',
        isCheckedIn: true,
        lateMinutes: 11,
      }),
    ]);
    expect(result.lateCancels).toEqual([
      expect.objectContaining({
        shiftId: DROPPED_ID,
        memberName: 'Vy NMK',
        savedStartTime: '20:00',
        savedEndTime: '24:00',
      }),
    ]);
    expect(
      result.emptySlots.map((slot) => [
        slot.date,
        slot.templateCode,
        slot.openShiftId,
      ]),
    ).toEqual([
      ['2026-12-04', 'TC-TT-C', null],
      ['2026-12-04', 'TC-TT-T', null],
      [SATURDAY, 'TC-CT-TM', DROPPED_ID],
      [SUNDAY, 'TC-CT-SS', null],
      [SUNDAY, 'TC-CT-TM', null],
    ]);
    expect(result.notSubmitted?.map((member) => member.memberName)).toEqual([
      'Vy NMK',
      'Linh LT1',
      'Xuân PNT',
    ]);
    expect(result.otTemplates.map((template) => template.code)).toEqual([
      'TC-OT-21/24',
    ]);

    const saturdayLate = result.tables?.weekend.rows
      .find((tableRow) => tableRow.templateId === WEEKEND_TOI_MUON.id)
      ?.cells.find((cell) => cell.date === SATURDAY);

    expect(saturdayLate?.items[0]).toMatchObject({
      state: 'EMPTY',
      cancelTrail: { memberName: 'Vy NMK' },
    });
  });

  it('gives a CS the same schedule with nothing to act on, cancel trail included', async () => {
    const result = (await callAs('huong', scheduleGet, {
      queryStringParameters: { weekStart: WEEK_START },
    })) as ScheduleOverview & { success: boolean };

    expect(result).toMatchObject({
      success: true,
      canManage: false,
      lateCancels: [],
      emptySlots: [],
      notSubmitted: null,
      otTemplates: [],
    });
    expect(
      result.tables?.weekend.rows
        .find((tableRow) => tableRow.templateId === WEEKEND_TOI_MUON.id)
        ?.cells.find((cell) => cell.date === SATURDAY)?.items[0],
    ).toMatchObject({ state: 'EMPTY', cancelTrail: { memberName: 'Vy NMK' } });
    expect(result.memberHours?.length).toBe(4);
  });

  it('serves the month view with every day of the month', async () => {
    const result = (await callAs(MANAGER, scheduleGet, {
      queryStringParameters: { month: '2026-12' },
    })) as ScheduleOverview & { success: boolean };

    expect(result).toMatchObject({
      success: true,
      mode: 'MONTH',
      month: '2026-12',
      tables: null,
      memberHours: null,
    });
    expect(result.monthDays).toHaveLength(31);
    expect(
      result.monthDays?.find((day) => day.date === THURSDAY)?.items,
    ).toHaveLength(3);
  });

  it('refuses a week that is not a Monday', async () => {
    expect(
      await callAs(MANAGER, scheduleGet, {
        queryStringParameters: { weekStart: THURSDAY },
      }),
    ).toEqual({
      success: false,
      error: 'weekStart must be a Monday (YYYY-MM-DD).',
    });
  });
});

describe('schedule-assign', () => {
  const assign = (body: Record<string, unknown>) =>
    callAs(MANAGER, scheduleAssign, { body });

  it('assigns, logs and tells the CS', async () => {
    const result = await assign({
      shiftTemplateId: WEEKEND_TOI_MUON.id,
      date: SUNDAY,
      memberId: 'xuan',
    });

    expect(result).toMatchObject({
      success: true,
      warnings: [],
      exceedsMaximum: false,
      notificationFailureCount: 0,
    });
    expect(writesNamed('createShift')[0].args.data).toMatchObject({
      memberId: 'xuan',
      date: SUNDAY,
      shiftTemplateId: WEEKEND_TOI_MUON.id,
      startTime: '20:00',
      endTime: '24:00',
      source: 'MANAGER',
      status: 'UPCOMING',
      savedAt: NOW.toISOString(),
    });
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      actorMemberId: MANAGER,
      action: 'SHIFT_ASSIGN',
    });
    expect(store.notifications).toEqual([
      expect.objectContaining({
        recipientMemberId: 'xuan',
        kind: 'SHIFT_ASSIGNED',
        title: 'Bạn được gán ca Tối muộn CN 06/12',
      }),
    ]);
  });

  it('warns past the weekend maximum but still assigns', async () => {
    store.shifts.push(
      row({ template: WEEKEND_SANG_SOM, date: SUNDAY, memberId: 'xuan' }),
      row({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
        memberId: 'xuan',
        source: 'SELF',
        savedAt: ictInstant(THURSDAY, '14:00'),
      }),
    );

    expect(
      await assign({
        shiftTemplateId: WEEKEND_TOI_MUON.id,
        date: SUNDAY,
        memberId: 'xuan',
      }),
    ).toMatchObject({
      success: true,
      exceedsMaximum: true,
      warnings: [{ message: 'More than {maximum} weekend shifts this week.' }],
    });
  });

  it('re-reads the slot and refuses one somebody took first', async () => {
    store.shifts.push(
      row({ template: WEEKEND_TOI_MUON, date: SUNDAY, memberId: 'linh' }),
    );

    expect(
      await assign({
        shiftTemplateId: WEEKEND_TOI_MUON.id,
        date: SUNDAY,
        memberId: 'xuan',
      }),
    ).toEqual({
      success: false,
      error: '{template} on {date} is already taken.',
      values: { template: 'TC-CT-TM', date: '06/12' },
    });
    expect(writesNamed('createShift')).toEqual([]);
  });

  it('sends hours a cancel freed to the claim route instead of writing over them', async () => {
    expect(
      await assign({
        shiftTemplateId: WEEKEND_TOI_MUON.id,
        date: SATURDAY,
        memberId: 'xuan',
      }),
    ).toEqual({
      success: false,
      error:
        'Part of this shift is waiting for cover. Assign that piece instead.',
    });
    expect(writesNamed('createShift')).toEqual([]);
  });

  it('refuses a locked month', async () => {
    store.timesheets = [
      buildTimesheetRow({ month: '2026-12', lockedAt: NOW.toISOString() }),
    ];

    expect(
      await assign({
        shiftTemplateId: WEEKEND_TOI_MUON.id,
        date: SATURDAY,
        memberId: 'xuan',
      }),
    ).toEqual({
      success: false,
      error: 'This month is locked. Unlock it before changing its shifts.',
    });
  });

  it('refuses a member who is not in CS Shift', async () => {
    expect(
      await assign({
        shiftTemplateId: WEEKEND_TOI_MUON.id,
        date: SATURDAY,
        memberId: 'stranger',
      }),
    ).toMatchObject({
      success: false,
      error: 'This person is not an active CS Shift member.',
    });
  });
});

describe('schedule-add-ot', () => {
  it('adds an OT row on a template, logs and tells the CS', async () => {
    const result = await callAs(MANAGER, scheduleAddOt, {
      body: {
        memberId: 'linh',
        date: SATURDAY,
        startTime: '21:00',
        endTime: '24:00',
        shiftTemplateId: OT_TEMPLATE.id,
      },
    });

    expect(result).toMatchObject({ success: true });
    expect(writesNamed('createShift')[0].args.data).toMatchObject({
      memberId: 'linh',
      source: 'OT',
      templateCode: 'TC-OT-21/24',
      startsAt: ictInstant(SATURDAY, '21:00'),
      endsAt: ictInstant(SUNDAY, '00:00'),
    });
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      action: 'SHIFT_ADD_OT',
    });
    expect(store.notifications[0]).toMatchObject({
      recipientMemberId: 'linh',
      kind: 'SHIFT_OT_ADDED',
    });
  });

  it('refuses an OT over the member own shift', async () => {
    expect(
      await callAs(MANAGER, scheduleAddOt, {
        body: {
          memberId: 'xuan',
          date: SATURDAY,
          startTime: '07:00',
          endTime: '09:00',
        },
      }),
    ).toMatchObject({
      success: false,
      error:
        'Overlaps a shift this person already has on {date} {startTime}–{endTime}.',
    });
    expect(writesNamed('createShift')).toEqual([]);
  });
});

describe('schedule-remind', () => {
  it('posts the open slots to the CTV group once per minute, however many clicks', async () => {
    const remind = () =>
      callAs(MANAGER, scheduleRemind, {
        body: { mode: 'EMPTY_SLOTS', weekStart: WEEK_START },
      });

    expect(await remind()).toMatchObject({ success: true, sentCount: 1 });
    expect(await remind()).toMatchObject({ success: true, sentCount: 0 });

    vi.setSystemTime(new Date(NOW.getTime() + 60_000));

    expect(await remind()).toMatchObject({ success: true, sentCount: 1 });
    expect(store.notifications).toHaveLength(2);
    expect(store.notifications[0]).toMatchObject({
      recipientMemberId: null,
      kind: 'SCHEDULE_EMPTY_SLOTS',
      dedupeKey: 'schedule-remind-empty:2026-11-30:2026-12-03T14:20:ctv',
    });
  });

  it('messages each CS who has not submitted next week', async () => {
    expect(
      await callAs(MANAGER, scheduleRemind, {
        body: { mode: 'NOT_SUBMITTED' },
      }),
    ).toMatchObject({ success: true, weekStart: '2026-12-07', sentCount: 3 });
    expect(
      store.notifications.map((notification) => notification.recipientMemberId),
    ).toEqual(['vy', 'linh', 'xuan']);
  });

  it('refuses an unknown mode', async () => {
    expect(
      await callAs(MANAGER, scheduleRemind, { body: { mode: 'ALL' } }),
    ).toEqual({
      success: false,
      error: 'mode must be EMPTY_SLOTS or NOT_SUBMITTED.',
    });
  });
});

describe('cancel-seen', () => {
  it('sets cancelSeenAt, logs it, and the banner goes away', async () => {
    expect(
      await callAs(MANAGER, cancelSeen, { body: { shiftId: DROPPED_ID } }),
    ).toEqual({
      success: true,
      shiftId: DROPPED_ID,
      cancelSeenAt: NOW.toISOString(),
    });
    expect(writesNamed('createShiftActivityLog')[0].args.data).toMatchObject({
      action: 'CANCEL_SEEN',
      entityId: DROPPED_ID,
    });

    const overview = (await callAs(MANAGER, scheduleGet, {
      queryStringParameters: { weekStart: WEEK_START },
    })) as ScheduleOverview;

    expect(overview.lateCancels).toEqual([]);
  });

  it('refuses a shift without a late cancel', async () => {
    expect(
      await callAs(MANAGER, cancelSeen, {
        body: { shiftId: `${TOI.id}-${THURSDAY}-vy` },
      }),
    ).toEqual({
      success: false,
      error: 'This shift has no late cancel to mark as seen.',
    });
  });
});

describe('a week past the registration week', () => {
  const WEEK_AFTER_NEXT = '2026-12-14';
  const TUESDAY_AFTER_NEXT = '2026-12-15';

  beforeEach(() => {
    store.shiftTemplates = store.shiftTemplates.map((template) =>
      template.id === CHIEU.id
        ? { ...template, fixedMemberIds: ['huong'] }
        : template.id === TOI.id
          ? { ...template, fixedMemberIds: ['vy'] }
          : template,
    );
  });

  it('plans its fixed staffing in memory, so fixed slots are neither empty nor written', async () => {
    const result = (await callAs(MANAGER, scheduleGet, {
      queryStringParameters: { weekStart: WEEK_AFTER_NEXT },
    })) as ScheduleOverview & { success: boolean };
    const tuesday = (templateId: string) =>
      result.tables?.weekday.rows
        .find((tableRow) => tableRow.templateId === templateId)
        ?.cells.find((cell) => cell.date === TUESDAY_AFTER_NEXT)
        ?.items.map((item) => [item.state, item.memberName, item.missingCount]);

    expect(tuesday(CHIEU.id)).toEqual([['UPCOMING', 'Hương ND', 0]]);
    expect(tuesday(TOI.id)).toEqual([
      ['UPCOMING', 'Vy NMK', 0],
      ['EMPTY', null, 1],
    ]);
    expect(
      result.emptySlots
        .filter((slot) => slot.date === TUESDAY_AFTER_NEXT)
        .map((slot) => [slot.templateCode, slot.missingCount]),
    ).toEqual([['TC-TT-T', 1]]);
    expect(
      writesNamed('createShift').filter(
        (write) => String(write.args.data.date) >= WEEK_AFTER_NEXT,
      ),
    ).toEqual([]);
  });

  it('refuses to assign over a fixed member, and fills a seat the fixed list leaves', async () => {
    expect(
      await callAs(MANAGER, scheduleAssign, {
        body: {
          shiftTemplateId: CHIEU.id,
          date: TUESDAY_AFTER_NEXT,
          memberId: 'xuan',
        },
      }),
    ).toMatchObject({
      success: false,
      error: '{template} on {date} is already taken.',
    });
    expect(
      await callAs(MANAGER, scheduleAssign, {
        body: {
          shiftTemplateId: TOI.id,
          date: TUESDAY_AFTER_NEXT,
          memberId: 'huong',
        },
      }),
    ).toMatchObject({ success: true });
  });
});
