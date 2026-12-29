import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type AppReviewRow } from '../../../types/app-review-row';
import { type CrispMessageRow } from '../../../types/crisp-message-row';
import { notify } from '../notify.util';
import { syncAppReviews } from '../sync-app-reviews.util';

vi.mock('../notify.util', () => ({ notify: vi.fn(async () => []) }));

type Row = Record<string, unknown>;

const NOW = new Date('2026-12-08T03:00:00.000Z');

const reviewEmail = ({
  reviewId = '2452669',
  rating = 5,
  body = '',
  kind = 'published',
}: {
  reviewId?: string;
  rating?: number;
  body?: string;
  kind?: 'published' | 'updated';
} = {}): string => {
  const title =
    kind === 'published'
      ? '**[MIDA Replay, Heatmap & Insight] Review by Blue Kettle published**'
      : '**[MIDA Replay, Heatmap & Insight] Review updated by Blue Kettle**';

  return `${title}

New review from Blue Kettle:

blue-kettle.myshopify.com
( https://blue-kettle.myshopify.com )

★★★★★
${rating} stars out of 5

${body === '' ? '' : `${body}\n\n`}Reply to review
( https://apps.shopify.com/partner/reviews/${reviewId} )

Shopify App Store logo`;
};

const message = (
  id: string,
  text: string | null,
  sentAt = '2026-12-08T02:50:00.000Z',
): CrispMessageRow => ({
  id,
  conversationId: 'conversation-1',
  sender: 'USER',
  messageType: 'text',
  text,
  content: null,
  isAutomated: false,
  sentAt,
  createdAt: sentAt,
});

type Store = {
  reviews: AppReviewRow[];
  // Simulates another run creating the row between our lookup and our create.
  concurrentReview?: AppReviewRow;
  failCreate?: boolean;
};

let store: Store;
const calls: string[] = [];

const client: ApiClient = {
  query: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      {
        __args?: {
          filter?: {
            externalId?: { in: string[] };
            shopDomain?: { eq: string };
          };
        };
      },
    ];

    calls.push(`query:${name}`);

    const externalIds = definition.__args?.filter?.externalId?.in ?? [];
    const shopDomain = definition.__args?.filter?.shopDomain?.eq;

    return {
      [name]: {
        edges: store.reviews
          .filter(
            (review) =>
              externalIds.includes(review.externalId ?? '') ||
              (shopDomain !== undefined && review.shopDomain === shopDomain),
          )
          .map((node) => ({
            node: { ...node, removedAt: node.removedAt ?? null },
          })),
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    };
  },
  mutation: async (request) => {
    const [name, definition] = Object.entries(request)[0] as [
      string,
      { __args: { id?: string; data: Row } },
    ];
    const { id, data } = definition.__args;

    calls.push(`mutation:${name}`);

    if (name === 'createAppReview') {
      if (store.concurrentReview !== undefined) {
        store.reviews.push(store.concurrentReview);
        store.concurrentReview = undefined;

        throw new Error('duplicate key value violates unique constraint');
      }

      if (store.failCreate === true) {
        throw new Error('The API is down.');
      }

      const row = { id: `review-${store.reviews.length + 1}`, ...data };

      store.reviews.push(row as AppReviewRow);

      return { [name]: { ...row } };
    }

    const index = store.reviews.findIndex((review) => review.id === id);

    store.reviews[index] = { ...store.reviews[index], ...data };

    return { [name]: { ...store.reviews[index] } };
  },
};

const mutationNames = (): string[] =>
  calls.filter((call) => call.startsWith('mutation'));

const sync = (messages: CrispMessageRow[]) =>
  syncAppReviews({ client, messages, now: NOW });

beforeEach(() => {
  store = { reviews: [] };
  calls.length = 0;
  vi.mocked(notify).mockClear();
});

describe('syncAppReviews', () => {
  it('stores a review email and attaches it to nobody', async () => {
    const summary = await sync([
      message('message-1', reviewEmail({ body: 'Great replays.' })),
    ]);

    expect(summary).toEqual({
      reviews: 1,
      created: 1,
      updated: 0,
      removed: 0,
      notified: 0,
    });
    expect(store.reviews).toEqual([
      {
        id: 'review-1',
        appName: 'MIDA',
        externalId: '2452669',
        storeName: 'Blue Kettle',
        shopDomain: 'blue-kettle.myshopify.com',
        rating: 5,
        body: 'Great replays.',
        isUpdate: false,
        publishedAt: '2026-12-08T02:50:00.000Z',
        lastEmailAt: '2026-12-08T02:50:00.000Z',
        reviewUrl: 'https://apps.shopify.com/partner/reviews/2452669',
        crispMessageId: 'message-1',
        originalRating: 5,
        ratingCountedAt: null,
      },
    ]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('marks the newest review of a store removed, once', async () => {
    await sync([message('message-1', reviewEmail({ rating: 2 }))]);

    const removal = message(
      'message-2',
      `Blue Kettle deleted their review of MIDA Replay,
Heatmap & Insight:

blue-kettle.myshopify.com
( https://blue-kettle.myshopify.com )`,
      '2026-12-08T02:55:00.000Z',
    );

    expect(await sync([removal])).toMatchObject({ created: 0, removed: 1 });
    expect(store.reviews[0].removedAt).toBe('2026-12-08T02:55:00.000Z');
    expect(await sync([removal])).toMatchObject({ removed: 0 });
  });

  it('skips ordinary messages without reading any review', async () => {
    const summary = await sync([
      message('message-1', 'Hi, how do I install the app?'),
      message('message-2', null),
    ]);

    expect(summary).toEqual({
      reviews: 0,
      created: 0,
      updated: 0,
      removed: 0,
      notified: 0,
    });
    expect(calls).toEqual([]);
  });

  it('tells the managers once about a new review of 3 stars or fewer, before storing it', async () => {
    vi.mocked(notify).mockImplementationOnce(async () => {
      calls.push('notify');

      return [];
    });

    const summary = await sync([
      message('message-1', reviewEmail({ rating: 2, body: 'Too slow.' })),
    ]);

    expect(summary).toMatchObject({ created: 1, notified: 1 });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(notify).mock.calls[0][1]).toMatchObject({
      kind: 'LOW_REVIEW',
      recipients: 'MANAGERS',
      dedupeKey: 'review:2452669',
      title: 'Review mới 2★ từ Blue Kettle',
    });
    expect(calls.indexOf('notify')).toBeLessThan(
      calls.indexOf('mutation:createAppReview'),
    );
  });

  it('writes and notifies nothing when the same messages are read again', async () => {
    const messages = [
      message('message-1', reviewEmail({ rating: 1 })),
      message(
        'message-2',
        reviewEmail({ reviewId: '2453175', body: 'Nice.' }),
        '2026-12-08T02:55:00.000Z',
      ),
    ];

    await sync(messages);

    const stored = structuredClone(store.reviews);

    calls.length = 0;
    vi.mocked(notify).mockClear();

    expect(await sync(messages)).toEqual({
      reviews: 2,
      created: 0,
      updated: 0,
      removed: 0,
      notified: 0,
    });
    expect(store.reviews).toEqual(stored);
    expect(calls.filter((call) => call.startsWith('mutation'))).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('lets an update email overwrite the review without a second notice', async () => {
    await sync([
      message('message-1', reviewEmail({ rating: 2, body: 'Slow.' })),
    ]);
    vi.mocked(notify).mockClear();

    const summary = await sync([
      message(
        'message-2',
        reviewEmail({
          kind: 'updated',
          rating: 5,
          body: 'Fixed, thanks.',
        }),
        '2026-12-08T02:58:00.000Z',
      ),
    ]);

    expect(summary).toMatchObject({ created: 0, updated: 1, notified: 0 });
    expect(store.reviews).toHaveLength(1);
    expect(store.reviews[0]).toMatchObject({
      rating: 5,
      body: 'Fixed, thanks.',
      isUpdate: true,
      publishedAt: '2026-12-08T02:50:00.000Z',
      crispMessageId: 'message-2',
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it('keeps the stored body when the update email has no text', async () => {
    await sync([
      message('message-1', reviewEmail({ rating: 2, body: 'Too slow.' })),
    ]);

    const summary = await sync([
      message(
        'message-2',
        reviewEmail({ kind: 'updated', rating: 4 }),
        '2026-12-08T02:58:00.000Z',
      ),
    ]);

    expect(summary).toMatchObject({ updated: 1, notified: 0 });
    expect(store.reviews[0]).toMatchObject({
      rating: 4,
      body: 'Too slow.',
      isUpdate: true,
      crispMessageId: 'message-2',
    });
  });

  it('creates one row holding the newest values when the batch has the original and its update', async () => {
    const original = message(
      'message-1',
      reviewEmail({ rating: 2, body: 'Slow.' }),
    );
    const update = message(
      'message-2',
      reviewEmail({ kind: 'updated', rating: 4, body: 'Better.' }),
      '2026-12-08T02:58:00.000Z',
    );

    const summary = await sync([update, original]);

    expect(summary).toMatchObject({ created: 1, updated: 0, notified: 1 });
    expect(mutationNames()).toEqual(['mutation:createAppReview']);
    expect(store.reviews[0]).toMatchObject({
      rating: 4,
      body: 'Better.',
      isUpdate: true,
      publishedAt: '2026-12-08T02:50:00.000Z',
      lastEmailAt: '2026-12-08T02:58:00.000Z',
      crispMessageId: 'message-2',
    });
  });

  it('writes nothing when an original and its update are read again', async () => {
    const original = message(
      'message-1',
      reviewEmail({ rating: 2, body: 'Slow.' }),
    );
    const update = message(
      'message-2',
      reviewEmail({ kind: 'updated', rating: 4, body: 'Better.' }),
      '2026-12-08T02:58:00.000Z',
    );

    await sync([original, update]);
    calls.length = 0;

    await sync([original, update]);

    expect(calls.filter((call) => call.startsWith('mutation'))).toEqual([]);
  });

  it('stores a low review from an old email without a notice', async () => {
    const summary = await sync([
      message(
        'message-1',
        reviewEmail({ rating: 1 }),
        '2026-12-05T20:18:26.184Z',
      ),
    ]);

    expect(summary).toMatchObject({ created: 1, notified: 0 });
    expect(notify).not.toHaveBeenCalled();
  });

  it('accepts the row another run created first and still applies its update', async () => {
    store.concurrentReview = {
      id: 'review-winner',
      appName: 'MIDA',
      externalId: '2452669',
      storeName: 'Blue Kettle',
      shopDomain: 'blue-kettle.myshopify.com',
      rating: 5,
      body: '',
      isUpdate: false,
      publishedAt: '2026-12-08T02:50:00.000Z',
      lastEmailAt: '2026-12-08T02:50:00.000Z',
      reviewUrl: 'https://apps.shopify.com/partner/reviews/2452669',
      crispMessageId: 'message-1',
      originalRating: null,
      ratingCountedAt: null,
      removedAt: null,
      csMemberId: null,
      bonusDecision: null,
      isDeductionExempt: false,
    };

    const summary = await sync([
      message(
        'message-2',
        reviewEmail({ kind: 'updated', rating: 3, body: 'Meh.' }),
        '2026-12-08T02:58:00.000Z',
      ),
    ]);

    expect(summary).toMatchObject({ created: 0, updated: 1 });
    expect(store.reviews).toHaveLength(1);
    expect(store.reviews[0]).toMatchObject({
      id: 'review-winner',
      rating: 3,
      isUpdate: true,
    });
  });

  it('throws when the create fails and no row exists', async () => {
    store.failCreate = true;

    await expect(sync([message('message-1', reviewEmail())])).rejects.toThrow(
      'The API is down.',
    );
  });

  describe('a review with several update emails', () => {
    const original = message(
      'message-1',
      reviewEmail({ rating: 2, body: 'Slow.' }),
      '2026-12-08T01:00:00.000Z',
    );
    const update1 = message(
      'message-2',
      reviewEmail({ kind: 'updated', rating: 4, body: 'Better.' }),
      '2026-12-08T02:00:00.000Z',
    );
    const update2 = message(
      'message-3',
      reviewEmail({ kind: 'updated', rating: 5, body: 'Fixed, thanks.' }),
      '2026-12-08T02:30:00.000Z',
    );

    it('writes nothing when the original and both updates are read again', async () => {
      await sync([original, update1, update2]);
      const stored = structuredClone(store.reviews);

      calls.length = 0;
      vi.mocked(notify).mockClear();

      expect(await sync([original, update1, update2])).toEqual({
        reviews: 3,
        created: 0,
        updated: 0,
        removed: 0,
        notified: 0,
      });
      expect(mutationNames()).toEqual([]);
      expect(store.reviews).toEqual(stored);
      expect(store.reviews[0]).toMatchObject({
        rating: 5,
        body: 'Fixed, thanks.',
        crispMessageId: 'message-3',
      });
    });

    it('writes once, in one step, when the updates arrive in later runs', async () => {
      await sync([original]);
      calls.length = 0;

      expect(await sync([original, update1, update2])).toMatchObject({
        created: 0,
        updated: 1,
      });
      expect(mutationNames()).toEqual(['mutation:updateAppReview']);
      expect(store.reviews[0]).toMatchObject({
        rating: 5,
        crispMessageId: 'message-3',
      });
    });

    it('does nothing when a later run sees only an older update', async () => {
      await sync([original, update1, update2]);
      calls.length = 0;

      expect(await sync([update1])).toMatchObject({ updated: 0, created: 0 });
      expect(await sync([original])).toMatchObject({ updated: 0, created: 0 });
      expect(mutationNames()).toEqual([]);
      expect(store.reviews[0]).toMatchObject({
        rating: 5,
        body: 'Fixed, thanks.',
        crispMessageId: 'message-3',
      });
    });

    it('writes one update for a fresh update among emails already applied', async () => {
      await sync([original, update1, update2]);
      calls.length = 0;

      const update3 = message(
        'message-4',
        reviewEmail({ kind: 'updated', rating: 3, body: 'Slow again.' }),
        '2026-12-08T02:45:00.000Z',
      );

      expect(await sync([original, update1, update2, update3])).toMatchObject({
        updated: 1,
        removed: 0,
        notified: 0,
      });
      expect(mutationNames()).toEqual(['mutation:updateAppReview']);
      expect(store.reviews[0]).toMatchObject({
        rating: 3,
        body: 'Slow again.',
        crispMessageId: 'message-4',
      });
    });
  });

  describe('with a review copied from the old sheet', () => {
    const fromSheet = {
      id: 'sheet-1',
      appName: 'MIDA',
      externalId: null,
      storeName: 'Blue Kettle',
      shopDomain: 'blue-kettle.myshopify.com',
      rating: 5,
      body: 'Great replays.',
      isUpdate: false,
      publishedAt: '2026-12-07T05:00:00.000Z',
      lastEmailAt: null,
      reviewUrl: null,
      crispMessageId: null,
      originalRating: 5,
      ratingCountedAt: null,
      removedAt: null,
      csMemberId: 'cs-1',
      bonusDecision: null,
      isDeductionExempt: false,
    } satisfies AppReviewRow;

    it('gives that row the Shopify id and keeps its CS', async () => {
      store.reviews.push({ ...fromSheet });

      await sync([
        message('message-1', reviewEmail({ body: 'Great replays.' })),
      ]);

      expect(store.reviews).toHaveLength(1);
      expect(store.reviews[0]).toMatchObject({
        id: 'sheet-1',
        externalId: '2452669',
        csMemberId: 'cs-1',
      });
    });

    it('follows a later change of stars', async () => {
      store.reviews.push({
        ...fromSheet,
        rating: 2,
        publishedAt: '2026-10-01T05:00:00.000Z',
      });

      await sync([message('message-1', reviewEmail({ kind: 'updated' }))]);

      expect(store.reviews).toHaveLength(1);
      expect(store.reviews[0].rating).toBe(5);
    });

    it('adds a new review of the same store as its own', async () => {
      store.reviews.push({
        ...fromSheet,
        publishedAt: '2026-10-01T05:00:00.000Z',
      });

      await sync([message('message-1', reviewEmail())]);

      expect(store.reviews).toHaveLength(2);
    });
  });
});
