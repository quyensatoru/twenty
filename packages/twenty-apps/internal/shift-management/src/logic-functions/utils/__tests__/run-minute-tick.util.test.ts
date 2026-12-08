import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { ensureWeekShifts } from '../ensure-week-shifts.util';
import { notify, type NotifyInput } from '../notify.util';
import {
  runMinuteTick,
  TICK_TIME_BUDGET_MILLISECONDS,
} from '../run-minute-tick.util';
import { sendWaitAlerts } from '../send-wait-alerts.util';
import { createLiveAppClient } from './live-api-client';

vi.mock('../notify.util', () => ({ notify: vi.fn() }));
vi.mock('../send-wait-alerts.util', () => ({
  sendWaitAlerts: vi.fn(async () => 0),
}));
vi.mock('../ensure-week-shifts.util', () => ({
  ensureWeekShifts: vi.fn(async () => []),
}));
vi.mock('../run-monthly-compute.util', () => ({
  runMonthlyCompute: vi.fn(async () => ({
    created: 0,
    updated: 0,
    skippedLocked: 0,
  })),
}));

const ict = (dateTime: string): Date => new Date(`${dateTime}:00+07:00`);

const EVENING_SHIFT = {
  id: 'shift-toi',
  name: 'TC-TT-T 2026-12-08',
  date: '2026-12-08',
  status: 'IN_PROGRESS',
  memberId: 'cs-an',
  templateCode: 'TC-TT-T',
  templateName: 'Tối',
  startTime: '19:00',
  endTime: '24:00',
  startsAt: ict('2026-12-08T19:00').toISOString(),
  endsAt: ict('2026-12-09T00:00').toISOString(),
  checkInAt: ict('2026-12-08T19:02').toISOString(),
  checkOutAt: null,
  needsCover: false,
  autoClosedAt: null,
  workingMinutes: null,
};

// Chiều 14:00–19:00 on leave, nobody has taken it over.
const LEAVE_SHIFT = {
  ...EVENING_SHIFT,
  id: 'shift-chieu',
  templateCode: 'TC-TT-C',
  templateName: 'Chiều',
  startTime: '14:00',
  endTime: '19:00',
  startsAt: ict('2026-12-08T14:00').toISOString(),
  endsAt: ict('2026-12-08T19:00').toISOString(),
  status: 'UPCOMING',
  checkInAt: null,
  needsCover: true,
};

type Store = {
  shifts: Record<string, unknown>[];
  notificationKeys: string[];
  activityLogs: { action: string; entityId: string }[];
  lockedMonths: string[];
};

let store: Store;
let mutations: { name: string; data: Record<string, unknown> }[];

const connection = (nodes: unknown[]) => ({
  edges: nodes.map((node) => ({ node })),
  pageInfo: { hasNextPage: false, endCursor: null },
});

const fakeClient: ApiClient = {
  query: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args?: { filter?: Record<string, unknown> } },
    ];
    const filter = definition.__args?.filter ?? {};

    switch (name) {
      case 'shifts': {
        const id = (filter.id as { eq?: string } | undefined)?.eq;

        return {
          shifts: connection(
            id === undefined
              ? store.shifts
              : store.shifts.filter((shift) => shift.id === id),
          ),
        };
      }
      case 'shiftMembers':
        return {
          shiftMembers: connection([
            {
              id: 'row-an',
              memberId: 'cs-an',
              memberRole: 'CS',
              isActive: true,
            },
            {
              id: 'row-lan',
              memberId: 'manager-lan',
              memberRole: 'MANAGER',
              isActive: true,
            },
          ]),
        };
      case 'shiftNotifications':
        return {
          shiftNotifications: connection(
            store.notificationKeys.map((dedupeKey) => ({
              id: dedupeKey,
              dedupeKey,
            })),
          ),
        };
      case 'shiftActivityLogs': {
        const [actionClause, entityClause] = filter.and as [
          { action: { eq: string } },
          { entityId: { in: string[] } },
        ];

        return {
          shiftActivityLogs: connection(
            store.activityLogs
              .filter(
                (log) =>
                  log.action === actionClause.action.eq &&
                  entityClause.entityId.in.includes(log.entityId),
              )
              .map((log) => ({ id: log.entityId, entityId: log.entityId })),
          ),
        };
      }
      case 'monthlyTimesheets': {
        const month = (
          (filter.and as Record<string, { eq?: string }>[])[0].month ?? {}
        ).eq;

        return {
          monthlyTimesheets: connection(
            store.lockedMonths.includes(month ?? '') ? [{ id: 'locked' }] : [],
          ),
        };
      }
      case 'workspaceMembers':
        return {
          workspaceMembers: connection([
            { id: 'cs-an', name: { firstName: 'An', lastName: 'Nguyễn' } },
          ]),
        };
      default:
        return { [name]: connection([]) };
    }
  },
  mutation: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: { id?: string; data: Record<string, unknown> } },
    ];
    const { id, data } = definition.__args;

    mutations.push({ name, data });

    if (name === 'updateShift') {
      store.shifts = store.shifts.map((shift) =>
        shift.id === id ? { ...shift, ...data } : shift,
      );
    }

    if (name === 'createShiftActivityLog') {
      store.activityLogs.push({
        action: String(data.action),
        entityId: String(data.entityId),
      });
    }

    return { [name]: { id: 'written', ...data } };
  },
};

const client = createLiveAppClient(fakeClient);

// Stores a row per recipient the way notify does, so the next tick sees it.
const storeNotification = async (_client: ApiClient, input: NotifyInput) => {
  const recipientIds =
    input.recipients === 'MANAGERS' ? ['manager-lan'] : input.recipients;

  store.notificationKeys.push(
    ...recipientIds.map((memberId) => `${input.dedupeKey}:${memberId}`),
    ...(input.includeCtvGroup ? [`${input.dedupeKey}:ctv`] : []),
  );

  return [];
};

const notifyCalls = () =>
  vi.mocked(notify).mock.calls.map(([, input]) => ({
    dedupeKey: input.dedupeKey,
    recipients: input.recipients,
    kind: input.kind,
  }));

const updates = () => mutations.filter(({ name }) => name === 'updateShift');

beforeEach(() => {
  store = {
    shifts: [EVENING_SHIFT],
    notificationKeys: [],
    activityLogs: [
      { action: 'TICK_JOB', entityId: 'generate-week:2026-12-14' },
    ],
    lockedMonths: [],
  };
  mutations = [];
  vi.mocked(notify).mockReset();
  vi.mocked(notify).mockImplementation(storeNotification);
  vi.mocked(sendWaitAlerts).mockClear();
  vi.mocked(ensureWeekShifts).mockClear();
});

describe('runMinuteTick', () => {
  it('auto-closes a shift left open and tells the CS and the managers (AC-14)', async () => {
    const result = await runMinuteTick(client, ict('2026-12-09T01:00'));

    expect(mutations[0]).toEqual({
      name: 'updateShift',
      data: {
        status: 'AUTO_CLOSED',
        workingMinutes: 0,
        autoClosedAt: ict('2026-12-09T01:00').toISOString(),
      },
    });
    expect(mutations[1].name).toBe('createShiftActivityLog');
    expect(notifyCalls()).toEqual([
      {
        dedupeKey: 'autoclose:shift-toi',
        recipients: ['cs-an'],
        kind: 'SHIFT_AUTO_CLOSED',
      },
      {
        dedupeKey: 'autoclose:shift-toi',
        recipients: 'MANAGERS',
        kind: 'SHIFT_AUTO_CLOSED',
      },
    ]);
    expect(sendWaitAlerts).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ done: 2, errors: [], stoppedEarly: false });

    vi.mocked(notify).mockClear();
    mutations = [];
    await runMinuteTick(client, ict('2026-12-09T01:01'));

    expect(mutations).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('does not close again once the notice went out', async () => {
    store.notificationKeys = ['autoclose:shift-toi:cs-an'];

    await runMinuteTick(client, ict('2026-12-09T01:01'));

    expect(mutations).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('leaves a row of a locked month alone', async () => {
    store.lockedMonths = ['2026-12'];

    await runMinuteTick(client, ict('2026-12-09T01:00'));

    expect(mutations).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('still alerts the managers when the CS notice fails, and retries only the CS next tick (AC-27)', async () => {
    store.shifts = [{ ...LEAVE_SHIFT, needsCover: false }];
    vi.mocked(notify).mockRejectedValueOnce(new Error('bell insert failed'));

    const first = await runMinuteTick(client, ict('2026-12-08T14:10'));

    expect(first.errors).toEqual([
      'no-check-in:shift-chieu:cs-an: bell insert failed',
    ]);
    expect(notifyCalls().map(({ recipients }) => recipients)).toEqual([
      ['cs-an'],
      'MANAGERS',
    ]);
    expect(store.notificationKeys).toEqual([
      'no-check-in:shift-chieu:cs-an:manager-lan',
    ]);

    vi.mocked(notify).mockClear();
    const second = await runMinuteTick(client, ict('2026-12-08T14:11'));

    expect(second.errors).toEqual([]);
    expect(notifyCalls()).toEqual([
      {
        dedupeKey: 'no-check-in:shift-chieu:cs-an',
        recipients: ['cs-an'],
        kind: 'NO_CHECK_IN_ALERT',
      },
    ]);

    vi.mocked(notify).mockClear();
    await runMinuteTick(client, ict('2026-12-08T14:12'));

    expect(notify).not.toHaveBeenCalled();
  });

  it('sends the auto-close notice on the next tick when it failed after the write, without touching the row', async () => {
    vi.mocked(notify)
      .mockRejectedValueOnce(new Error('bell insert failed'))
      .mockRejectedValueOnce(new Error('bell insert failed'));

    const first = await runMinuteTick(client, ict('2026-12-09T01:00'));

    expect(first.errors).toHaveLength(1);
    expect(updates()).toHaveLength(1);
    expect(store.notificationKeys).toEqual([]);

    vi.mocked(notify).mockClear();
    mutations = [];
    await runMinuteTick(client, ict('2026-12-09T01:01'));

    expect(updates()).toEqual([]);
    expect(notifyCalls().map(({ recipients }) => recipients)).toEqual([
      ['cs-an'],
      'MANAGERS',
    ]);

    vi.mocked(notify).mockClear();
    await runMinuteTick(client, ict('2026-12-09T01:02'));

    expect(notify).not.toHaveBeenCalled();
  });

  it('keeps a row with an undecided leave with its holder and tells managers once', async () => {
    store.shifts = [LEAVE_SHIFT];

    await runMinuteTick(client, ict('2026-12-08T12:00'));

    expect(updates()).toEqual([]);
    expect(notifyCalls()).toEqual([
      {
        dedupeKey: 'pending-leave:shift-chieu',
        recipients: 'MANAGERS',
        kind: 'LEAVE_PENDING_NEAR_START',
      },
    ]);
  });

  it('sends the unfilled notice on the next tick when it failed after the write, without touching the row', async () => {
    store.shifts = [{ ...LEAVE_SHIFT, status: 'OPEN', memberId: null }];
    vi.mocked(notify).mockRejectedValueOnce(new Error('bell insert failed'));

    const first = await runMinuteTick(client, ict('2026-12-08T12:00'));

    expect(first.errors).toEqual(['unfilled:shift-chieu: bell insert failed']);
    expect(updates()).toEqual([
      { name: 'updateShift', data: { status: 'UNFILLED', memberId: null } },
    ]);

    vi.mocked(notify).mockClear();
    mutations = [];
    await runMinuteTick(client, ict('2026-12-08T12:01'));

    expect(updates()).toEqual([]);
    expect(notifyCalls()).toEqual([
      {
        dedupeKey: 'unfilled:shift-chieu',
        recipients: 'MANAGERS',
        kind: 'SHIFT_UNFILLED',
      },
    ]);

    vi.mocked(notify).mockClear();
    await runMinuteTick(client, ict('2026-12-08T12:02'));

    expect(notify).not.toHaveBeenCalled();
  });

  it('never reports an UNFILLED row the tick did not empty', async () => {
    store.shifts = [{ ...LEAVE_SHIFT, status: 'UNFILLED', memberId: null }];

    await runMinuteTick(client, ict('2026-12-08T12:01'));

    expect(notify).not.toHaveBeenCalled();
  });

  it('opens next week once and records it as done', async () => {
    store.shifts = [];
    store.activityLogs = [];

    await runMinuteTick(client, ict('2026-12-09T10:00'));

    expect(ensureWeekShifts).toHaveBeenCalledWith(
      client,
      '2026-12-14',
      ict('2026-12-09T10:00'),
    );
    expect(mutations).toEqual([
      {
        name: 'createShiftActivityLog',
        data: expect.objectContaining({
          action: 'TICK_JOB',
          entityId: 'generate-week:2026-12-14',
        }),
      },
    ]);
  });

  it('stops before the time budget and leaves the rest for the next tick', async () => {
    let clock = 0;
    const readClock = () => {
      clock += TICK_TIME_BUDGET_MILLISECONDS;

      return clock;
    };

    const result = await runMinuteTick(
      client,
      ict('2026-12-09T01:00'),
      readClock,
    );

    expect(result.stoppedEarly).toBe(true);
    expect(mutations).toEqual([]);
  });

  it('reports a failing action and goes on with the next one', async () => {
    vi.mocked(notify).mockRejectedValueOnce(new Error('bell insert failed'));
    store.activityLogs = [];

    const result = await runMinuteTick(client, ict('2026-12-09T01:00'));

    expect(result.errors).toEqual(['autoclose:shift-toi: bell insert failed']);
    expect(ensureWeekShifts).toHaveBeenCalledOnce();
  });
});
