import { describe, expect, it } from 'vitest';

import { type AppReviewRow } from '../../types/app-review-row';
import {
  buildReviewsOverview,
  isLowReviewRating,
  matchesReviewRating,
  matchesReviewSearch,
} from '../build-reviews-overview.util';

const review = (
  id: string,
  rating: number | null,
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

const REVIEWS = [
  review('1', 5, '2026-12-01T00:00:00.000Z'),
  review('2', 2, '2026-12-03T00:00:00.000Z', { body: 'Slow replays' }),
  review('3', 4, '2026-12-02T00:00:00.000Z', { storeName: 'Blue Kettle' }),
  review('4', 5, '2026-12-04T00:00:00.000Z'),
];

describe('buildReviewsOverview', () => {
  it('counts the month: total, average, 3 stars or fewer and the distribution', () => {
    const { summary } = buildReviewsOverview({
      reviews: REVIEWS,
      rating: { kind: 'ALL' },
      search: '',
    });

    expect(summary).toEqual({
      total: 4,
      averageRating: 4,
      lowCount: 1,
      distribution: [
        { rating: 5, count: 2 },
        { rating: 4, count: 1 },
        { rating: 3, count: 0 },
        { rating: 2, count: 1 },
        { rating: 1, count: 0 },
      ],
    });
  });

  it('lists the newest first without the crisp message id', () => {
    const { reviews } = buildReviewsOverview({
      reviews: REVIEWS,
      rating: { kind: 'ALL' },
      search: '',
    });

    expect(reviews.map((entry) => entry.id)).toEqual(['4', '2', '3', '1']);
    expect(reviews[0]).not.toHaveProperty('crispMessageId');
    expect(reviews[0]).not.toHaveProperty('lastEmailAt');
  });

  it('narrows the list by rating and search but not the cards', () => {
    const low = buildReviewsOverview({
      reviews: REVIEWS,
      rating: { kind: 'LOW', maxRating: 3 },
      search: '',
    });
    const found = buildReviewsOverview({
      reviews: REVIEWS,
      rating: { kind: 'ALL' },
      search: 'KETTLE',
    });
    const inBody = buildReviewsOverview({
      reviews: REVIEWS,
      rating: { kind: 'EXACT', rating: 2 },
      search: 'replays',
    });

    expect(low.reviews.map((entry) => entry.id)).toEqual(['2']);
    expect(found.reviews.map((entry) => entry.id)).toEqual(['3']);
    expect(inBody.reviews.map((entry) => entry.id)).toEqual(['2']);
    expect(low.summary.total).toBe(4);
    expect(found.summary.total).toBe(4);
  });

  it('has no average for an empty month', () => {
    expect(
      buildReviewsOverview({
        reviews: [],
        rating: { kind: 'ALL' },
        search: '',
      }).summary,
    ).toMatchObject({ total: 0, averageRating: null, lowCount: 0 });
  });

  it('leaves an unrated review out of the 3 stars or fewer list, like the card', () => {
    const overview = buildReviewsOverview({
      reviews: [...REVIEWS, review('5', null, '2026-12-05T00:00:00.000Z')],
      rating: { kind: 'LOW', maxRating: 3 },
      search: '',
    });

    expect(overview.reviews.map((entry) => entry.id)).toEqual(['2']);
    expect(overview.summary.lowCount).toBe(1);
  });
});

describe('review matchers', () => {
  const unrated = review('5', null, '2026-12-05T00:00:00.000Z', {
    storeName: 'Blue Kettle',
  });

  it('does not treat a missing rating as low or as any star level', () => {
    expect(isLowReviewRating(null)).toBe(false);
    expect(isLowReviewRating(3)).toBe(true);
    expect(isLowReviewRating(4)).toBe(false);
    expect(matchesReviewRating(unrated, { kind: 'LOW', maxRating: 3 })).toBe(
      false,
    );
    expect(matchesReviewRating(unrated, { kind: 'ALL' })).toBe(true);
  });

  it('ignores surrounding spaces and case in the search', () => {
    expect(matchesReviewSearch(unrated, '  kettle ')).toBe(true);
    expect(matchesReviewSearch(unrated, '   ')).toBe(true);
    expect(matchesReviewSearch(unrated, 'lumen')).toBe(false);
  });
});
