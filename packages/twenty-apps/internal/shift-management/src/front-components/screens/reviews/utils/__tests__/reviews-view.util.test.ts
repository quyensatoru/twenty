import { describe, expect, it } from 'vitest';

import { type ReviewView } from '../../../../../types/reviews-screen-overview';
import {
  filterReviews,
  isLowReview,
  readDistributionBars,
  readStars,
} from '../reviews-view.util';

const review = (overrides: Partial<ReviewView>): ReviewView => ({
  id: 'review',
  appName: 'MIDA',
  externalId: '2453175',
  storeName: 'Karen Ryan Art',
  shopDomain: 'karen-ryan-art.myshopify.com',
  rating: 5,
  body: 'Super easy to set up',
  isUpdate: false,
  publishedAt: '2026-12-03T02:25:00.000Z',
  reviewUrl: 'https://apps.shopify.com/partner/reviews/2453175',
  ...overrides,
});

const REVIEWS = [
  review({ id: 'five' }),
  review({
    id: 'four',
    rating: 4,
    storeName: 'Krescend',
    shopDomain: 'konopie-zabki.myshopify.com',
    body: '',
  }),
  review({
    id: 'three',
    rating: 3,
    storeName: 'Lumen Home',
    shopDomain: 'lumen-home.myshopify.com',
    body: 'The dashboard is slow on our store',
  }),
  review({ id: 'one', rating: 1, storeName: 'Chosen Not Chased', body: null }),
];

const ids = (reviews: ReviewView[]) => reviews.map((entry) => entry.id);

describe('filterReviews', () => {
  it('keeps every review for Tất cả', () => {
    expect(
      ids(filterReviews({ reviews: REVIEWS, rating: 'ALL', search: '' })),
    ).toEqual(['five', 'four', 'three', 'one']);
  });

  it('keeps one star level, or 3 stars and below', () => {
    expect(
      ids(filterReviews({ reviews: REVIEWS, rating: '4', search: '' })),
    ).toEqual(['four']);
    expect(
      ids(filterReviews({ reviews: REVIEWS, rating: 'LOW', search: '' })),
    ).toEqual(['three', 'one']);
  });

  it('leaves an unrated review out of 3 stars and below', () => {
    expect(
      ids(
        filterReviews({
          reviews: [...REVIEWS, review({ id: 'unrated', rating: null })],
          rating: 'LOW',
          search: '',
        }),
      ),
    ).toEqual(['three', 'one']);
  });

  it('searches store name, shop domain and content, ignoring case', () => {
    expect(
      ids(
        filterReviews({ reviews: REVIEWS, rating: 'ALL', search: 'KRESCEND' }),
      ),
    ).toEqual(['four']);
    expect(
      ids(
        filterReviews({ reviews: REVIEWS, rating: 'ALL', search: 'konopie' }),
      ),
    ).toEqual(['four']);
    expect(
      ids(
        filterReviews({
          reviews: REVIEWS,
          rating: 'LOW',
          search: ' dashboard ',
        }),
      ),
    ).toEqual(['three']);
  });
});

describe('readDistributionBars', () => {
  it('sizes each star level by its share and flags 3 stars and below', () => {
    expect(
      readDistributionBars([
        { rating: 5, count: 6 },
        { rating: 4, count: 0 },
        { rating: 3, count: 1 },
        { rating: 2, count: 0 },
        { rating: 1, count: 0 },
      ]),
    ).toEqual([
      { rating: 5, count: 6, percent: 86, isLow: false },
      { rating: 4, count: 0, percent: 0, isLow: false },
      { rating: 3, count: 1, percent: 14, isLow: true },
      { rating: 2, count: 0, percent: 0, isLow: true },
      { rating: 1, count: 0, percent: 0, isLow: true },
    ]);
  });

  it('draws empty bars for a month without reviews', () => {
    expect(readDistributionBars([{ rating: 5, count: 0 }])).toEqual([
      { rating: 5, count: 0, percent: 0, isLow: false },
    ]);
  });
});

describe('stars', () => {
  it('draws the rating out of five', () => {
    expect(readStars(3)).toBe('★★★☆☆');
    expect(readStars(null)).toBe('☆☆☆☆☆');
  });

  it('treats 3 stars and below as low', () => {
    expect(isLowReview(3)).toBe(true);
    expect(isLowReview(4)).toBe(false);
    expect(isLowReview(null)).toBe(false);
  });
});
