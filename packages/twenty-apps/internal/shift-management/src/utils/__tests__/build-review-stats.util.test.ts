import { describe, expect, it } from 'vitest';

import { type AppReviewRow } from '../../types/app-review-row';
import { buildReviewStats, sumMonths } from '../build-review-stats.util';

const review = (patch: Partial<AppReviewRow>): AppReviewRow => ({
  id: 'review-1',
  appName: 'BLOY',
  externalId: null,
  storeName: null,
  shopDomain: null,
  rating: 5,
  body: '',
  isUpdate: false,
  publishedAt: '2026-11-10T03:00:00.000Z',
  lastEmailAt: null,
  reviewUrl: null,
  crispMessageId: null,
  originalRating: null,
  ratingCountedAt: null,
  removedAt: null,
  csMemberId: 'cs-1',
  bonusDecision: null,
  isDeductionExempt: false,
  ...patch,
});

const build = (reviews: AppReviewRow[]) =>
  buildReviewStats({
    reviews,
    year: 2026,
    memberNameById: new Map([['cs-1', 'Chloe']]),
  });

describe('buildReviewStats', () => {
  it('counts by month, stars and length', () => {
    const { team, members } = build([
      review({ body: 'x'.repeat(149) }),
      review({ body: 'x'.repeat(150) }),
      review({ body: 'x'.repeat(350) }),
      review({ body: 'x'.repeat(351) }),
      review({ rating: 2, body: 'bad' }),
    ]);

    expect(team.ratings['5'][10]).toBe(4);
    expect(team.short[10]).toBe(2);
    expect(members[0]).toMatchObject({ memberName: 'Chloe' });
    expect(members[0].short[10]).toBe(1);
    expect(members[0].medium[10]).toBe(2);
    expect(members[0].long[10]).toBe(1);
    expect(members[0].ratings['2'][10]).toBe(1);
  });

  it('leaves out duplicates and other years', () => {
    const { team, members } = build([
      review({ bonusDecision: 'DUPLICATE' }),
      review({ publishedAt: '2025-11-10T03:00:00.000Z' }),
    ]);

    expect(sumMonths(team.ratings['5'])).toBe(0);
    expect(members).toEqual([]);
  });

  it('puts reviews without a CS last', () => {
    const { members } = build([
      review({ csMemberId: null }),
      review({ csMemberId: null }),
      review({}),
    ]);

    expect(members.map(({ memberId }) => memberId)).toEqual(['cs-1', null]);
  });
});
