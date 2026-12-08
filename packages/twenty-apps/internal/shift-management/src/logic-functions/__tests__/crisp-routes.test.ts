import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import crispOverview from '../crisp-overview';
import crispWaitIgnore from '../crisp-wait-ignore';
import { forbidden } from '../utils/http-response.util';
import { readShiftAccess } from '../utils/read-shift-access.util';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

type Mutation = { name: string; args: Record<string, unknown> };

let waits: CrispResponseWaitRow[];
let lockedMonths: string[];
const mutations: Mutation[] = [];

const fakeClient: ApiClient = {
  query: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args?: { filter?: Record<string, unknown> } },
    ];

    if (name === 'crispResponseWaits') {
      const filter = definition.__args?.filter as
        | { id?: { eq: string } }
        | undefined;
      const rows =
        filter?.id === undefined
          ? waits
          : waits.filter((wait) => wait.id === filter.id?.eq);

      return { crispResponseWaits: { edges: rows.map((node) => ({ node })) } };
    }

    if (name === 'monthlyTimesheets') {
      const month = (
        definition.__args?.filter as { and: { month?: { eq: string } }[] }
      ).and[0].month?.eq;

      return {
        monthlyTimesheets: {
          edges: lockedMonths.includes(month ?? '')
            ? [{ node: { id: 'locked' } }]
            : [],
        },
      };
    }

    return { [name]: { edges: [] } };
  },
  mutation: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: Record<string, unknown> },
    ];

    mutations.push({ name, args: definition.__args });

    return { [name]: { id: 'written', ...(definition.__args.data as object) } };
  },
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));

const MANAGER_ACCESS = {
  workspaceMemberId: 'manager-1',
  role: 'MANAGER',
  member: null,
};

const SLOW_WAIT: CrispResponseWaitRow = {
  id: 'wait-1',
  name: null,
  crispConversationId: 'conversation-1',
  sessionId: 'session_1',
  websiteId: 'website-1',
  appName: 'MIDA',
  shopDomain: 'blue-kettle.myshopify.com',
  customerMessageAt: '2026-12-08T07:20:00.000Z',
  endedAt: '2026-12-08T07:51:00.000Z',
  endedBy: 'REPLY',
  waitMinutes: 31,
  level: 'VERY_SLOW',
  memberIds: ['cs-1'],
  shiftIds: ['shift-1'],
  isOutsideShift: false,
  alertSentAt: null,
  ignoredById: null,
  ignoreReason: null,
  ignoredAt: null,
};

const callIgnore = async (body: Record<string, unknown>) =>
  (await crispWaitIgnore.config.handler(
    { body } as never,
    { workspaceMemberId: 'manager-1' } as never,
  )) as Record<string, unknown>;

beforeEach(() => {
  waits = [{ ...SLOW_WAIT }];
  lockedMonths = [];
  mutations.length = 0;
  vi.mocked(readShiftAccess).mockResolvedValue(MANAGER_ACCESS as never);
});

describe('crisp-wait-ignore', () => {
  it('answers 403 to a CS', async () => {
    const denial = forbidden('You do not have permission to do this.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await callIgnore({ waitId: 'wait-1', reason: 'Thanks only' })).toBe(
      denial,
    );
    expect(readShiftAccess).toHaveBeenCalledWith(expect.anything(), 'MANAGE');
    expect(mutations).toEqual([]);
  });

  it('refuses without a reason (AC-23)', async () => {
    expect(await callIgnore({ waitId: 'wait-1', reason: '   ' })).toEqual({
      success: false,
      error: 'Write why this wait is excluded.',
    });
    expect(mutations).toEqual([]);
  });

  it('excludes the wait and logs who did it (AC-23)', async () => {
    const result = await callIgnore({
      waitId: 'wait-1',
      reason: ' Customer only said thanks ',
    });

    expect(result.success).toBe(true);
    expect(mutations[0]).toMatchObject({
      name: 'updateCrispResponseWait',
      args: {
        id: 'wait-1',
        data: {
          ignoredById: 'manager-1',
          ignoreReason: 'Customer only said thanks',
          ignoredAt: expect.any(String),
        },
      },
    });
    expect(mutations[1]).toMatchObject({
      name: 'createShiftActivityLog',
      args: {
        data: {
          actorMemberId: 'manager-1',
          action: 'CRISP_WAIT_IGNORE',
          entityId: 'wait-1',
        },
      },
    });
  });

  it('refuses a wait already excluded or in a locked month', async () => {
    waits = [{ ...SLOW_WAIT, ignoredAt: '2026-12-08T09:00:00.000Z' }];
    expect(await callIgnore({ waitId: 'wait-1', reason: 'x' })).toMatchObject({
      success: false,
      error: 'This wait is already excluded.',
    });

    waits = [{ ...SLOW_WAIT }];
    lockedMonths = ['2026-12'];
    expect(await callIgnore({ waitId: 'wait-1', reason: 'x' })).toMatchObject({
      success: false,
      error: 'Unlock the month before changing its figures.',
    });
    expect(mutations).toEqual([]);
  });
});

describe('crisp-overview', () => {
  const callOverview = async (queryStringParameters: Record<string, string>) =>
    (await crispOverview.config.handler(
      { queryStringParameters } as never,
      { workspaceMemberId: 'cs-1' } as never,
    )) as Record<string, unknown>;

  it('refuses a weekStart that is not a Monday', async () => {
    expect(await callOverview({ weekStart: '2026-12-08' })).toEqual({
      success: false,
      error: 'weekStart must be a Monday (YYYY-MM-DD).',
    });
  });

  it('answers the week for any role, with the ignore button for managers only', async () => {
    vi.mocked(readShiftAccess).mockResolvedValue({
      workspaceMemberId: 'cs-1',
      role: 'CS',
      member: null,
    } as never);

    const result = await callOverview({ weekStart: '2026-12-07', app: 'MIDA' });

    expect(readShiftAccess).toHaveBeenCalledWith(expect.anything(), 'READ');
    expect(result).toMatchObject({
      success: true,
      period: 'WEEK',
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
      month: null,
      app: 'MIDA',
      canIgnore: false,
      crispSyncedAt: null,
      thresholds: { slowReplyMinutes: 5, verySlowReplyMinutes: 20 },
    });
  });

  it('answers a month with the per-CS table and no shift grid', async () => {
    const result = await callOverview({ month: '2026-12' });

    expect(result).toMatchObject({
      success: true,
      period: 'MONTH',
      month: '2026-12',
      weekStart: null,
      weekEnd: null,
      shiftGrid: null,
      cards: { customerMessageCount: 1, verySlowCount: 1 },
      members: [expect.objectContaining({ memberId: 'cs-1', waitCount: 1 })],
    });
  });

  it('refuses both or neither of weekStart and month', async () => {
    const error = {
      success: false,
      error: 'Pass exactly one of weekStart or month.',
    };

    expect(await callOverview({})).toEqual(error);
    expect(
      await callOverview({ weekStart: '2026-12-07', month: '2026-12' }),
    ).toEqual(error);
  });
});
