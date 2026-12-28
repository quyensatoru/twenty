import { describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type CrispMessageRow } from '../../../types/crisp-message-row';
import { type CrispResponseWaitRow } from '../../../types/crisp-response-wait-row';
import { type CrispShiftRow } from '../../../types/crisp-shift-row';
import { requestCrispPage } from '../request-crisp-page.util';
import { runCrispWaitSync } from '../run-crisp-wait-sync.util';
import {
  compareRows,
  createCrispPageFake,
  matchesFilter as matches,
} from './crisp-rest-fake';
import { createLiveAppClient } from './live-api-client';

vi.mock('../request-crisp-page.util', () => ({ requestCrispPage: vi.fn() }));

type Condition = Record<string, unknown>;
type Row = Record<string, unknown>;

const at = (time: string, day = '08'): string =>
  new Date(`2026-12-${day}T${time}:00+07:00`).toISOString();

type QueryArgs = {
  filter?: Condition;
  orderBy?: Record<string, string>[];
  first?: number;
  after?: string;
};

const queries: { name: string; first?: number }[] = [];
const mutations: string[] = [];

type Store = {
  messages: CrispMessageRow[];
  waits: CrispResponseWaitRow[];
  shifts: CrispShiftRow[];
  settings: Row[];
  reviews: Row[];
  failReviewWrites?: boolean;
  conversations?: Row[];
  // The wait write (1-based) that fails, as the rate limit did live.
  failWaitWriteNumber?: number;
  waitWrites?: number;
  failStateWrite?: boolean;
};

const WAIT_DEFAULTS = {
  alertSentAt: null,
  ignoredById: null,
  ignoreReason: null,
  ignoredAt: null,
};

const createClient = (store: Store): ApiClient => {
  let nextId = 0;

  vi.mocked(requestCrispPage).mockImplementation(
    createCrispPageFake(
      () => ({
        crispMessages: store.messages,
        crispConversations: store.conversations ?? [
          {
            id: 'conversation-1',
            sessionId: 'session_1',
            websiteId: 'website-1',
            appName: 'MIDA',
            shopDomain: 'blue-kettle.myshopify.com',
          },
        ],
      }),
      ({ objectName, limit }) =>
        queries.push({ name: objectName, first: limit }),
    ),
  );

  const tables = (): Record<string, Row[]> => ({
    crispResponseWaits: store.waits,
    shifts: store.shifts,
    shiftSettings: store.settings,
    appReviews: store.reviews,
    shiftMembers: [
      {
        memberId: 'cs-chieu',
        memberRole: 'CS',
        crispName: 'Lan Anh',
        mattermostUserId: null,
        isActive: true,
        leftAt: null,
      },
    ],
  });

  return createLiveAppClient({
    query: async (request) => {
      const [name, definition] = Object.entries(request)[0] as [
        string,
        { __args?: QueryArgs },
      ];
      const { filter, orderBy = [], first, after } = definition.__args ?? {};
      const rows = (tables()[name] ?? [])
        .filter((row) => (filter === undefined ? true : matches(row, filter)))
        .sort((left, right) => compareRows(left, right, orderBy));
      const start = after === undefined ? 0 : Number(after);
      const end = first === undefined ? rows.length : start + first;

      queries.push({ name, first });

      return {
        [name]: {
          edges: rows.slice(start, end).map((node) => ({ node: { ...node } })),
          pageInfo: { hasNextPage: end < rows.length, endCursor: String(end) },
        },
      };
    },
    mutation: async (request) => {
      const [name, definition] = Object.entries(request)[0] as [
        string,
        {
          __args: {
            id?: string;
            data?: Row | Row[];
            upsert?: boolean;
            filter?: { id: { in: string[] } };
          };
        },
      ];
      const { id, data = {}, upsert, filter } = definition.__args;

      mutations.push(name);

      if (name.endsWith('CrispResponseWaits')) {
        store.waitWrites = (store.waitWrites ?? 0) + 1;

        if (store.waitWrites === store.failWaitWriteNumber) {
          throw new Error('Rate limit exceeded for application');
        }
      }

      if (name === 'createCrispResponseWaits') {
        for (const row of data as Row[]) {
          const index = store.waits.findIndex((wait) => wait.id === row.id);

          if (upsert === true && index >= 0) {
            store.waits[index] = { ...store.waits[index], ...row };
            continue;
          }

          nextId += 1;
          store.waits.push({
            ...WAIT_DEFAULTS,
            ...row,
            id: `wait-${nextId}`,
          } as CrispResponseWaitRow);
        }
      } else if (name === 'deleteCrispResponseWaits') {
        const ids = filter?.id.in ?? [];

        store.waits = store.waits.filter((wait) => !ids.includes(wait.id));
      } else if (name === 'createAppReview') {
        if (store.failReviewWrites === true) {
          throw new Error('The API is down.');
        }

        store.reviews.push({
          id: `review-${store.reviews.length + 1}`,
          ...(data as Row),
        });
      } else if (name === 'updateAppReview') {
        const index = store.reviews.findIndex((review) => review.id === id);

        store.reviews[index] = { ...store.reviews[index], ...(data as Row) };
      } else if (name === 'createShiftSetting') {
        if (store.failStateWrite === true) {
          throw new Error('The API is down.');
        }

        store.settings.push({ id: 'setting-1', ...(data as Row) });

        return { [name]: { id: 'setting-1' } };
      } else if (name === 'updateShiftSetting') {
        if (store.failStateWrite === true) {
          throw new Error('The API is down.');
        }

        store.settings[0] = { ...store.settings[0], ...(data as Row) };
      }

      return { [name]: { id: id ?? 'created' } };
    },
  });
};

const message = (
  id: string,
  sender: 'USER' | 'OPERATOR',
  sentAt: string,
  createdAt = sentAt,
): CrispMessageRow => ({
  id,
  conversationId: 'conversation-1',
  sender,
  messageType: 'text',
  text: sender === 'USER' ? 'Help please' : 'On it',
  content: null,
  isAutomated: false,
  sentAt,
  createdAt,
});

const CHIEU_SHIFT: CrispShiftRow = {
  id: 'shift-chieu',
  date: '2026-12-08',
  memberId: 'cs-chieu',
  status: 'IN_PROGRESS',
  templateName: 'Chiều',
  templateCode: 'TC-TT-C',
  startTime: '14:00',
  endTime: '19:00',
  startsAt: at('14:00'),
  endsAt: at('19:00'),
};

const createStore = (): Store => ({
  messages: [],
  waits: [],
  shifts: [CHIEU_SHIFT],
  settings: [],
  reviews: [],
});

const REVIEW_EMAIL = `**[MIDA Replay, Heatmap & Insight] Review by Karen Ryan Art published**

New review from Karen Ryan Art:

tgxqxs-gf.myshopify.com
( https://tgxqxs-gf.myshopify.com )

★★★★★
5 stars out of 5

Reply to review
( https://apps.shopify.com/partner/reviews/2453175 )`;

// Settings, the message pages, members, and per batch: conversations, waits,
// messages, shifts, writes and the cursor.
const REQUESTS_PER_RUN_BOUND = 60;

// One customer message in each of `count` conversations, the index-th created
// at `createdAt(index)`.
const seedConversations = (
  store: Store,
  count: number,
  createdAt: (index: number) => string,
) => {
  const ids = Array.from(
    { length: count },
    (_, index) => `conversation-${String(index + 1).padStart(4, '0')}`,
  );

  store.conversations = ids.map((id) => ({
    id,
    sessionId: `session_${id}`,
    websiteId: 'website-1',
    appName: 'MIDA',
    shopDomain: `${id}.myshopify.com`,
  }));
  store.messages.push(
    ...ids.map((conversationId, index) => ({
      ...message(
        `m${String(index + 1).padStart(5, '0')}`,
        'USER',
        at('14:00'),
        createdAt(index),
      ),
      conversationId,
    })),
  );
};

describe('runCrispWaitSync', () => {
  it('opens a pending wait, then ends it on the next run without a duplicate', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push(message('m1', 'USER', at('14:20')));
    await runCrispWaitSync(client, new Date(at('14:21')));

    expect(store.waits).toMatchObject([
      {
        name: 'MIDA · blue-kettle.myshopify.com · 14:20 08/12',
        crispConversationId: 'conversation-1',
        appName: 'MIDA',
        level: 'PENDING',
        memberIds: ['cs-chieu'],
        shiftIds: ['shift-chieu'],
      },
    ]);
    expect(store.settings[0]).toMatchObject({
      name: 'CS Shift settings',
      crispCursorAt: at('14:20'),
      crispSyncedAt: at('14:21'),
    });

    store.messages.push(message('m2', 'OPERATOR', at('14:31')));
    await runCrispWaitSync(client, new Date(at('14:35')));

    expect(store.waits).toHaveLength(1);
    expect(store.waits[0]).toMatchObject({
      id: 'wait-1',
      level: 'SLOW',
      waitMinutes: 11,
      endedBy: 'REPLY',
      endedAt: at('14:31'),
    });
  });

  it('writes nothing when it reruns over the same messages', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push(
      message('m1', 'USER', at('14:20')),
      message('m2', 'OPERATOR', at('14:24')),
      message('m3', 'USER', at('15:00')),
    );
    await runCrispWaitSync(client, new Date(at('15:01')));
    const firstRun = structuredClone(store.waits);

    expect(firstRun).toHaveLength(2);

    store.settings[0].crispCursorAt = null;
    const summary = await runCrispWaitSync(client, new Date(at('15:02')));

    expect(store.waits).toEqual(firstRun);
    expect(summary).toMatchObject({ created: 0, updated: 0, deleted: 0 });
  });

  // The live API reads the cleared crispCursorId back as ''.
  it('reads on from a cursor whose id was cleared, without an id filter', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push(message('m1', 'USER', at('14:20')));
    await runCrispWaitSync(client, new Date(at('14:21')));
    expect(store.settings[0]).toMatchObject({ crispCursorId: null });

    vi.mocked(requestCrispPage).mockClear();
    store.messages.push(message('m2', 'OPERATOR', at('14:30')));
    const summary = await runCrispWaitSync(client, new Date(at('14:31')));

    expect(summary).toMatchObject({ messages: 1, updated: 1 });
    expect(
      JSON.stringify(vi.mocked(requestCrispPage).mock.calls),
    ).not.toContain('"gt":""');
  });

  it('reads the conversations of one moment with more than 50 in URL-sized chunks', async () => {
    const store = createStore();
    const client = createClient(store);

    seedConversations(store, 120, () => at('14:20'));
    queries.length = 0;

    await runCrispWaitSync(client, new Date(at('14:21')));

    expect(store.waits).toHaveLength(120);
    expect(store.waits.every((wait) => wait.appName === 'MIDA')).toBe(true);
    expect(
      queries.filter((query) => query.name === 'crispConversations'),
    ).toHaveLength(3);
  });

  it('replays 25 conversations a batch, saves the cursor after each, and leaves the rest past 4 batches', async () => {
    const store = createStore();
    const client = createClient(store);
    const createdAt = (index: number) =>
      new Date(Date.parse(at('14:00')) + index * 1000).toISOString();

    seedConversations(store, 120, createdAt);
    mutations.length = 0;

    const first = await runCrispWaitSync(client, new Date(at('14:30')));

    expect(store.waits).toHaveLength(100);
    expect(first).toMatchObject({
      isCapped: true,
      conversations: 100,
      cursorAt: createdAt(99),
      cursorId: null,
    });
    expect(store.settings[0]).toMatchObject({ crispCursorAt: createdAt(99) });
    expect(
      mutations.filter((name) => name === 'createCrispResponseWaits'),
    ).toHaveLength(4);
    expect(mutations.filter((name) => /ShiftSetting$/.test(name))).toHaveLength(
      4,
    );

    const second = await runCrispWaitSync(client, new Date(at('14:31')));

    expect(second).toMatchObject({ isCapped: false, conversations: 20 });
    expect(store.waits).toHaveLength(120);
    expect(
      new Set(store.waits.map((wait) => wait.crispConversationId)).size,
    ).toBe(120);
  });

  it('keeps the cursor of the last saved batch when a write fails, and the next run resumes there', async () => {
    const store = createStore();
    const client = createClient(store);
    const createdAt = (index: number) =>
      new Date(Date.parse(at('14:00')) + index * 1000).toISOString();

    seedConversations(store, 60, createdAt);
    store.failWaitWriteNumber = 2;

    await expect(
      runCrispWaitSync(client, new Date(at('14:30'))),
    ).rejects.toThrow('Rate limit exceeded');
    expect(store.waits).toHaveLength(25);
    expect(store.settings[0]).toMatchObject({
      crispCursorAt: createdAt(24),
      crispCursorId: null,
    });

    store.failWaitWriteNumber = undefined;
    vi.mocked(requestCrispPage).mockClear();
    const resumed = await runCrispWaitSync(client, new Date(at('14:31')));

    expect(resumed).toMatchObject({ messages: 35, conversations: 35 });
    expect(store.waits).toHaveLength(60);
    expect(
      new Set(store.waits.map((wait) => wait.crispConversationId)).size,
    ).toBe(60);
  });

  it('writes no duplicate when a batch landed but its cursor did not', async () => {
    const store = createStore();
    const client = createClient(store);
    const createdAt = (index: number) =>
      new Date(Date.parse(at('14:00')) + index * 1000).toISOString();

    seedConversations(store, 30, createdAt);
    store.failStateWrite = true;

    await expect(
      runCrispWaitSync(client, new Date(at('14:30'))),
    ).rejects.toThrow('The API is down.');
    expect(store.waits).toHaveLength(25);

    store.failStateWrite = false;
    const retried = await runCrispWaitSync(client, new Date(at('14:31')));

    expect(retried).toMatchObject({ created: 5, updated: 0, deleted: 0 });
    expect(store.waits).toHaveLength(30);
  });

  it('bounds the requests of a run whatever the backlog', async () => {
    const store = createStore();
    const client = createClient(store);

    seedConversations(store, 2000, (index) =>
      new Date(Date.parse(at('14:00')) + index * 1000).toISOString(),
    );
    queries.length = 0;
    mutations.length = 0;

    await runCrispWaitSync(client, new Date(at('15:00')));

    // GraphQL and REST reads plus writes; the app budget is 500 a minute.
    expect(queries.length + mutations.length).toBeLessThanOrEqual(
      REQUESTS_PER_RUN_BOUND,
    );
  });

  it('recomputes a closed wait when a late delivery lands inside it', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push(
      message('m1', 'USER', at('14:20')),
      message('m2', 'OPERATOR', at('14:40')),
    );
    await runCrispWaitSync(client, new Date(at('14:41')));
    expect(store.waits[0]).toMatchObject({ waitMinutes: 20, level: 'SLOW' });

    // An earlier reply the webhook missed, imported later by the hourly sync.
    store.messages.push(message('m3', 'OPERATOR', at('14:23'), at('15:17')));
    await runCrispWaitSync(client, new Date(at('15:20')));

    expect(store.waits).toHaveLength(1);
    expect(store.waits[0]).toMatchObject({
      id: 'wait-1',
      waitMinutes: 3,
      level: 'OK',
      endedAt: at('14:23'),
    });
  });

  it('keeps a manager’s exclusion when the wait is recomputed', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push(message('m1', 'USER', at('14:20')));
    await runCrispWaitSync(client, new Date(at('14:21')));
    store.waits[0] = {
      ...store.waits[0],
      ignoredAt: at('14:30'),
      ignoredById: 'manager-1',
      ignoreReason: 'Customer only said thanks',
    };

    store.messages.push(message('m2', 'OPERATOR', at('14:50')));
    await runCrispWaitSync(client, new Date(at('14:55')));

    expect(store.waits[0]).toMatchObject({
      level: 'VERY_SLOW',
      ignoredAt: at('14:30'),
      ignoreReason: 'Customer only said thanks',
    });
  });

  it('works off a burst larger than the per-run cap and then stops', async () => {
    const store = createStore();
    const client = createClient(store);
    const importedAt = at('14:30');
    const conversationIds = Array.from(
      { length: 30 },
      (_unused, index) => `conversation-${index}`,
    );

    store.conversations = conversationIds.map((id) => ({
      id,
      sessionId: id,
      websiteId: 'website-1',
      appName: 'MIDA',
      shopDomain: null,
    }));
    // An import writes 2,600 rows in one moment, then 300 arrive one by one.
    for (let index = 0; index < 2900; index += 1) {
      const isImport = index < 2600;

      store.messages.push({
        ...message(
          `m${String(index).padStart(5, '0')}`,
          'USER',
          new Date(Date.parse(at('14:00')) + index * 500).toISOString(),
          isImport
            ? importedAt
            : new Date(Date.parse(at('14:31')) + index).toISOString(),
        ),
        conversationId: conversationIds[index % conversationIds.length],
      });
    }
    queries.length = 0;

    const runs = [];

    for (let run = 0; run < 4; run += 1) {
      runs.push(await runCrispWaitSync(client, new Date(at('15:00'))));
    }

    expect(runs.map((summary) => summary.messages)).toEqual([2000, 900, 0, 0]);
    expect(runs.map((summary) => summary.isCapped)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(runs[0]).toMatchObject({ cursorAt: importedAt, cursorId: 'm01999' });
    expect(runs[1].cursorId).toBeNull();
    expect(
      queries.every((query) => query.first === undefined || query.first <= 200),
    ).toBe(true);
    // Every conversation got its single open wait, none twice.
    expect(store.waits).toHaveLength(conversationIds.length);
    expect(
      new Set(store.waits.map((wait) => wait.crispConversationId)).size,
    ).toBe(conversationIds.length);
  });

  it('replays a row committed late with a createdAt under the cursor', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push(message('m1', 'USER', at('14:37'), at('14:38')));
    await runCrispWaitSync(client, new Date(at('14:38')));
    expect(store.waits[0]).toMatchObject({ level: 'PENDING' });

    store.messages.push(message('m2', 'OPERATOR', at('14:39'), at('14:37')));
    const summary = await runCrispWaitSync(client, new Date(at('14:40')));

    expect(summary).toMatchObject({ messages: 0, cursorAt: at('14:38') });
    expect(store.waits).toHaveLength(1);
    expect(store.waits[0]).toMatchObject({ level: 'OK', waitMinutes: 2 });
  });

  it('stores the review emails of the same messages, once, and opens no wait for them', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push({
      ...message('m1', 'USER', at('14:20')),
      text: REVIEW_EMAIL,
    });
    const summary = await runCrispWaitSync(client, new Date(at('14:21')));

    expect(summary.reviews).toEqual({
      reviews: 1,
      created: 1,
      updated: 0,
      removed: 0,
      notified: 0,
    });
    expect(store.waits).toEqual([]);
    expect(store.reviews).toMatchObject([
      {
        appName: 'MIDA',
        externalId: '2453175',
        storeName: 'Karen Ryan Art',
        rating: 5,
        crispMessageId: 'm1',
        publishedAt: at('14:20'),
      },
    ]);

    // Same messages again, through the cursor reset and then as late rows.
    store.settings[0].crispCursorAt = null;
    const rerun = await runCrispWaitSync(client, new Date(at('14:22')));

    expect(rerun.reviews).toMatchObject({ created: 0, updated: 0 });
    expect(store.reviews).toHaveLength(1);
  });

  it('stores a review email committed late under the cursor', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push(message('m1', 'USER', at('14:37'), at('14:38')));
    await runCrispWaitSync(client, new Date(at('14:38')));

    store.messages.push({
      ...message('m2', 'USER', at('14:36'), at('14:37')),
      text: REVIEW_EMAIL,
    });
    const summary = await runCrispWaitSync(client, new Date(at('14:40')));

    expect(summary).toMatchObject({ messages: 0, cursorAt: at('14:38') });
    expect(summary.reviews).toMatchObject({ created: 1 });
    expect(store.reviews).toHaveLength(1);
  });

  it('writes the waits and moves the cursor when the review step fails', async () => {
    const store = createStore();
    const client = createClient(store);

    store.failReviewWrites = true;
    store.messages.push(message('m1', 'USER', at('14:20')), {
      ...message('m2', 'USER', at('14:21')),
      text: REVIEW_EMAIL,
    });

    const summary = await runCrispWaitSync(client, new Date(at('14:22')));

    expect(summary.reviewError).toBe('The API is down.');
    expect(summary.reviews).toEqual({
      reviews: 0,
      created: 0,
      updated: 0,
      removed: 0,
      notified: 0,
    });
    expect(store.waits).toMatchObject([
      { crispConversationId: 'conversation-1', level: 'PENDING' },
    ]);
    expect(store.reviews).toEqual([]);
    expect(store.settings[0]).toMatchObject({
      crispCursorAt: at('14:21'),
      crispSyncedAt: at('14:22'),
    });

    // The next cron run still overlaps the cursor and replays the email.
    store.failReviewWrites = false;
    const next = await runCrispWaitSync(client, new Date(at('14:27')));

    expect(next).toMatchObject({ messages: 0, reviewError: null });
    expect(next.reviews).toMatchObject({ created: 1 });
    expect(store.reviews).toHaveLength(1);
  });

  it('reports no review error when the review step works', async () => {
    const store = createStore();
    const client = createClient(store);

    store.messages.push({
      ...message('m1', 'USER', at('14:20')),
      text: REVIEW_EMAIL,
    });

    expect(await runCrispWaitSync(client, new Date(at('14:21')))).toMatchObject(
      { reviewError: null, reviews: { created: 1 } },
    );
  });
});
