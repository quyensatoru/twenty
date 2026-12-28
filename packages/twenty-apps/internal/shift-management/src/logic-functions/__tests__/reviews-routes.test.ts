import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type AppReviewRow } from '../../types/app-review-row';
import { type CrispMessageRow } from '../../types/crisp-message-row';
import reviewsGet from '../reviews-get';
import reviewsSyncNow from '../reviews-sync-now';
import { createCrispPageFake } from '../utils/__tests__/crisp-rest-fake';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';
import { forbidden } from '../utils/http-response.util';
import { readShiftAccess } from '../utils/read-shift-access.util';
import { requestCrispPage } from '../utils/request-crisp-page.util';

type Condition = Record<string, unknown>;
type Mutation = { name: string; args: Record<string, unknown> };

const readComparable = (value: unknown): number | string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)
    ? Date.parse(value)
    : (value as string);

const escapeRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// SQL LIKE: % matches any run of characters, newlines included.
const likeToRegExp = (pattern: string): RegExp =>
  new RegExp(
    `^${pattern.split('%').map(escapeRegExp).join('[\\s\\S]*')}$`,
    'i',
  );

const matches = (row: Record<string, unknown>, filter: Condition): boolean =>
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
        return readComparable(value) >= readComparable(operand);
      case 'lt':
        return readComparable(value) < readComparable(operand);
      case 'ilike':
        return likeToRegExp(String(operand)).test(String(value));
      default:
        throw new Error(`Unsupported operator ${operator}`);
    }
  });

let reviews: AppReviewRow[];
let crispMessages: CrispMessageRow[];
let settings: Record<string, unknown>[];
const queries: { name: string; filter: Condition | undefined }[] = [];
const mutations: Mutation[] = [];

const fakeClient: ApiClient = {
  query: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args?: { filter?: Condition } },
    ];
    const filter = definition.__args?.filter;
    const table: Record<string, unknown>[] =
      name === 'appReviews'
        ? reviews
        : name === 'shiftSettings'
          ? settings
          : [];

    queries.push({ name, filter });

    return {
      [name]: {
        edges: table
          .filter((row) => (filter === undefined ? true : matches(row, filter)))
          .map((node) => ({ node: { ...node } })),
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    };
  },
  mutation: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: { data: Record<string, unknown> } },
    ];

    mutations.push({ name, args: definition.__args });

    if (name === 'createAppReview') {
      const row = {
        id: `review-${reviews.length + 1}`,
        ...definition.__args.data,
      } as AppReviewRow;

      reviews.push(row);

      return { [name]: { ...row } };
    }

    return { [name]: { id: 'written' } };
  },
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));
vi.mock('../utils/notify.util', () => ({ notify: vi.fn(async () => []) }));
vi.mock('../utils/request-crisp-page.util', () => ({
  requestCrispPage: vi.fn(),
}));

const MANAGER_ACCESS = {
  workspaceMemberId: 'manager-1',
  role: 'MANAGER',
  member: null,
};
const CS_ACCESS = { workspaceMemberId: 'cs-1', role: 'CS', member: null };

const review = (
  id: string,
  rating: number,
  publishedAt: string,
  patch: Partial<AppReviewRow> = {},
): AppReviewRow => ({
  id,
  appName: 'MIDA',
  externalId: id,
  storeName: `Store ${id}`,
  shopDomain: `${id}.myshopify.com`,
  rating,
  body: '',
  isUpdate: false,
  publishedAt,
  lastEmailAt: publishedAt,
  reviewUrl: `https://apps.shopify.com/partner/reviews/${id}`,
  crispMessageId: `message-${id}`,
  originalRating: null,
  ratingCountedAt: null,
  removedAt: null,
  csMemberId: null,
  bonusDecision: null,
  isDeductionExempt: false,
  ...patch,
});

const callGet = async (query: Record<string, string> = {}) =>
  (await reviewsGet.config.handler(
    { queryStringParameters: query } as never,
    { workspaceMemberId: 'cs-1' } as never,
  )) as Record<string, unknown>;

const callSyncNow = async () =>
  (await reviewsSyncNow.config.handler(
    { body: {} } as never,
    { workspaceMemberId: 'manager-1' } as never,
  )) as Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-08T03:00:00.000Z'));
  reviews = [
    review('1', 5, '2026-12-01T05:00:00.000Z'),
    review('2', 2, '2026-12-03T05:00:00.000Z', { body: 'Slow replays' }),
    review('3', 4, '2026-12-04T05:00:00.000Z', { appName: 'BLOY' }),
    review('4', 1, '2026-11-20T05:00:00.000Z'),
  ];
  crispMessages = [];
  settings = [{ id: 'setting-1', crispSyncedAt: '2026-12-08T02:55:00.000Z' }];
  queries.length = 0;
  mutations.length = 0;
  vi.mocked(requestCrispPage).mockImplementation(
    createCrispPageFake(
      () => ({ crispMessages }),
      ({ objectName, filter }) => queries.push({ name: objectName, filter }),
    ),
  );
  vi.mocked(readShiftAccess).mockResolvedValue(CS_ACCESS as never);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('reviews-get', () => {
  it('answers 403 to someone without a CS Shift role', async () => {
    const denial = forbidden('You do not have access to CS Shift.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await callGet()).toBe(denial);
    expect(readShiftAccess).toHaveBeenCalledWith(expect.anything(), 'READ');
    expect(queries).toEqual([]);
  });

  it('gives a CS the current month, newest first, and no sync button', async () => {
    const result = await callGet();

    expect(result).toMatchObject({
      success: true,
      month: '2026-12',
      app: 'ALL',
      canSync: false,
      syncedAt: '2026-12-08T02:55:00.000Z',
      summary: {
        total: 3,
        averageRating: 3.67,
        lowCount: 1,
      },
    });
    expect((result.reviews as AppReviewRow[]).map((entry) => entry.id)).toEqual(
      ['3', '2', '1'],
    );
    expect(result.reviews).not.toContainEqual(
      expect.objectContaining({ crispMessageId: expect.anything() }),
    );
  });

  it('lets a manager sync', async () => {
    vi.mocked(readShiftAccess).mockResolvedValue(MANAGER_ACCESS as never);

    expect(await callGet()).toMatchObject({ canSync: true });
  });

  it('filters by month and app, then narrows the list by rating and search', async () => {
    expect(await callGet({ month: '2026-11' })).toMatchObject({
      month: '2026-11',
      summary: { total: 1, lowCount: 1 },
    });

    const mida = await callGet({ app: 'MIDA' });

    expect(mida).toMatchObject({ app: 'MIDA', summary: { total: 2 } });

    const low = await callGet({
      app: 'MIDA',
      rating: 'LOW',
      search: 'REPLAYS',
    });

    expect(low).toMatchObject({ summary: { total: 2 } });
    expect((low.reviews as AppReviewRow[]).map((entry) => entry.id)).toEqual([
      '2',
    ]);
  });

  it('refuses a malformed month or rating', async () => {
    expect(await callGet({ month: 'December' })).toEqual({
      success: false,
      error: 'month must be in the form YYYY-MM.',
    });
    expect(await callGet({ rating: '9' })).toEqual({
      success: false,
      error: 'rating must be ALL, LOW or a number from 1 to 5.',
    });
  });
});

describe('reviews-sync-now', () => {
  const emailMessage = (id: string, sentAt: string): CrispMessageRow => ({
    id,
    conversationId: 'conversation-1',
    sender: 'USER',
    messageType: 'text',
    text: `**[MIDA Fraud Filter, Bot Blocker] Review by Krescend published**

New review from Krescend:

konopie-zabki.myshopify.com
( https://konopie-zabki.myshopify.com )

★★★★★
5 stars out of 5

Reply to review
( https://apps.shopify.com/partner/reviews/2453482 )`,
    content: null,
    isAutomated: false,
    sentAt,
    createdAt: sentAt,
  });

  it('answers 403 to a CS', async () => {
    const denial = forbidden('You do not have permission to do this.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await callSyncNow()).toBe(denial);
    expect(readShiftAccess).toHaveBeenCalledWith(expect.anything(), 'MANAGE');
    expect(queries).toEqual([]);
    expect(mutations).toEqual([]);
  });

  it('reads the review emails of the last 30 days and never touches the Crisp cursor', async () => {
    vi.mocked(readShiftAccess).mockResolvedValue(MANAGER_ACCESS as never);
    reviews = [];
    crispMessages = [
      emailMessage('message-new', '2026-12-07T00:56:45.546Z'),
      emailMessage('message-old', '2026-10-01T00:56:45.546Z'),
    ];

    const result = await callSyncNow();

    expect(result).toMatchObject({
      success: true,
      from: '2026-11-08T03:00:00.000Z',
      messages: 1,
      reviews: 1,
      created: 1,
    });
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({
      appName: 'FRAUD',
      externalId: '2453482',
      crispMessageId: 'message-new',
    });
    expect(mutations.map((mutation) => mutation.name)).toEqual([
      'createAppReview',
    ]);
    expect(queries.map((query) => query.name)).not.toContain('shiftSettings');
  });

  it('writes nothing the second time', async () => {
    vi.mocked(readShiftAccess).mockResolvedValue(MANAGER_ACCESS as never);
    reviews = [];
    crispMessages = [emailMessage('message-new', '2026-12-07T00:56:45.546Z')];

    await callSyncNow();
    mutations.length = 0;

    expect(await callSyncNow()).toMatchObject({
      success: true,
      reviews: 1,
      created: 0,
      updated: 0,
    });
    expect(mutations).toEqual([]);
  });
});
