import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import {
  type PerformanceFhrt,
  type PerformanceReviewStats,
  type PerformanceRules,
} from '../../types/performance';
import performanceFhrtGet from '../performance-fhrt-get';
import performanceReviewsGet from '../performance-reviews-get';
import performanceRulesGet from '../performance-rules-get';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';
import { readShiftAccess } from '../utils/read-shift-access.util';

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));

const FAST = { midaSeconds: 30, bloySeconds: 30, isPolicyViolation: false };
const SLOWER = { midaSeconds: 50, bloySeconds: 50, isPolicyViolation: false };

const store: Record<string, Record<string, unknown>[]> = {
  bonusMonths: [
    {
      id: 'month-11',
      month: '2026-11',
      configPatch: { bcMemberIds: ['bc-1'] },
      memberInputs: { 'cs-1': FAST, 'cs-2': SLOWER, 'former:Lucy': SLOWER },
      snapshot: null,
      closedAt: null,
      closedById: null,
    },
  ],
  appReviews: [
    {
      id: 'review-1',
      appName: 'BLOY',
      rating: 5,
      body: 'Great',
      publishedAt: '2026-11-10T03:00:00.000Z',
      csMemberId: 'former:Lucy',
      bonusDecision: null,
      removedAt: null,
      ratingCountedAt: null,
    },
  ],
  workspaceMembers: [
    { id: 'cs-1', name: { firstName: 'Chloe', lastName: '' } },
    { id: 'cs-2', name: { firstName: 'Emma', lastName: '' } },
  ],
};

const queriedMemberIds: string[] = [];

const fakeClient: ApiClient = {
  query: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args?: { filter?: { id?: { in?: string[] } } } },
    ];

    if (name === 'workspaceMembers') {
      queriedMemberIds.push(...(definition.__args?.filter?.id?.in ?? []));
    }

    return {
      [name]: {
        edges: (store[name] ?? []).map((node) => ({ node: { ...node } })),
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    };
  },
  mutation: async () => {
    throw new Error('These routes only read.');
  },
};

const as = (role: 'CS' | 'MANAGER', workspaceMemberId: string) =>
  vi
    .mocked(readShiftAccess)
    .mockResolvedValue({ workspaceMemberId, role, member: null });

const call = async <TResult>(
  route: typeof performanceFhrtGet,
  queryStringParameters: Record<string, string> = {},
) =>
  (await route.config.handler(
    { queryStringParameters } as never,
    {} as never,
  )) as TResult & { success: boolean };

beforeEach(() => {
  queriedMemberIds.length = 0;
});

describe('performance-fhrt-get', () => {
  it('shows a CS the ranking but only their own amount', async () => {
    as('CS', 'cs-1');

    const { canManage, months } =
      await call<PerformanceFhrt>(performanceFhrtGet);

    expect(canManage).toBe(false);
    expect(
      months[0].entries.map(({ memberName, rank, amount }) => [
        memberName,
        rank,
        amount === null,
      ]),
    ).toEqual([
      ['Chloe', 1, false],
      ['Emma', 2, true],
      ['Lucy', 2, true],
    ]);
  });

  it('shows a manager every amount', async () => {
    as('MANAGER', 'manager-1');

    const { months } = await call<PerformanceFhrt>(performanceFhrtGet);

    expect(months[0].entries.every(({ amount }) => amount !== null)).toBe(true);
  });

  it('names a former CS without looking them up', async () => {
    as('MANAGER', 'manager-1');
    await call(performanceFhrtGet);

    expect(queriedMemberIds).toEqual(['cs-1', 'cs-2']);
  });
});

describe('performance-reviews-get', () => {
  it('counts a year of reviews per CS', async () => {
    as('CS', 'cs-1');

    const stats = await call<PerformanceReviewStats>(performanceReviewsGet, {
      year: '2026',
    });

    expect(stats.members[0].memberName).toBe('Lucy');
    expect(stats.members[0].ratings['5'][10]).toBe(1);
  });

  it('refuses a year it cannot read', async () => {
    as('CS', 'cs-1');

    expect((await call(performanceReviewsGet, { year: 'last' })).success).toBe(
      false,
    );
  });
});

describe('performance-rules-get', () => {
  it('gives the team the rules without naming the BCs', async () => {
    as('CS', 'cs-1');

    const rules = await call<PerformanceRules>(performanceRulesGet);

    expect(rules).toMatchObject({ success: true, canManage: false });
    expect(JSON.stringify(rules)).not.toContain('bc-1');
  });
});
