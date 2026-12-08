import { describe, expect, it } from 'vitest';

import { readReviewsQuery } from '../read-reviews-query.util';

// 2026-12-08 in ICT.
const NOW = new Date('2026-12-08T03:00:00.000Z');

describe('readReviewsQuery', () => {
  it('defaults to the current ICT month with no filter', () => {
    expect(readReviewsQuery({}, NOW)).toEqual({
      ok: true,
      value: {
        month: '2026-12',
        startsAt: '2026-11-30T17:00:00.000Z',
        endsAt: '2026-12-31T17:00:00.000Z',
        appName: null,
        rating: { kind: 'ALL' },
        search: '',
      },
    });
  });

  it('reads the month, app, rating and search', () => {
    expect(
      readReviewsQuery(
        { month: '2026-11', app: 'MIDA', rating: 'LOW', search: ' kettle ' },
        NOW,
      ),
    ).toMatchObject({
      ok: true,
      value: {
        month: '2026-11',
        appName: 'MIDA',
        rating: { kind: 'LOW', maxRating: 3 },
        search: 'kettle',
      },
    });
    expect(readReviewsQuery({ rating: '4', app: 'ALL' }, NOW)).toMatchObject({
      ok: true,
      value: { appName: null, rating: { kind: 'EXACT', rating: 4 } },
    });
  });

  it('refuses a malformed month or rating', () => {
    expect(readReviewsQuery({ month: '2026-13' }, NOW)).toEqual({
      ok: false,
      error: 'month must be in the form YYYY-MM.',
    });
    expect(readReviewsQuery({ rating: '6' }, NOW)).toEqual({
      ok: false,
      error: 'rating must be ALL, LOW or a number from 1 to 5.',
    });
    expect(readReviewsQuery({ rating: 'five' }, NOW).ok).toBe(false);
  });
});
