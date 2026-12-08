import { describe, expect, it } from 'vitest';

import {
  buildLowReviewNotification,
  shouldNotifyLowReview,
} from '../build-low-review-notification.util';

const REVIEW = {
  externalId: '2452669',
  appName: 'MIDA',
  storeName: 'Blue Kettle',
  shopDomain: 'blue-kettle.myshopify.com',
  rating: 2,
  body: 'Too slow.',
  reviewUrl: 'https://apps.shopify.com/partner/reviews/2452669',
};

describe('buildLowReviewNotification', () => {
  it('tells the managers, once per review, in Vietnamese', () => {
    expect(buildLowReviewNotification(REVIEW)).toEqual({
      kind: 'LOW_REVIEW',
      title: 'Review mới 2★ từ Blue Kettle',
      body: [
        'Too slow.',
        'MIDA · blue-kettle.myshopify.com',
        'Xem trên App Store: https://apps.shopify.com/partner/reviews/2452669',
      ].join('\n'),
      link: '#tab=reviews',
      recipients: 'MANAGERS',
      includeCtvGroup: false,
      dedupeKey: 'review:2452669',
      actorMemberId: null,
    });
  });

  it('says so when the merchant left stars only', () => {
    expect(buildLowReviewNotification({ ...REVIEW, body: '' }).body).toMatch(
      /^Khách chỉ chấm sao, không viết nội dung\./,
    );
  });
});

describe('shouldNotifyLowReview', () => {
  const NOW = new Date('2026-12-08T03:00:00.000Z');

  it('notifies for 3 stars or fewer of a recent email', () => {
    const sentAt = '2026-12-08T02:55:00.000Z';

    expect(shouldNotifyLowReview({ rating: 1, sentAt, now: NOW })).toBe(true);
    expect(shouldNotifyLowReview({ rating: 3, sentAt, now: NOW })).toBe(true);
    expect(shouldNotifyLowReview({ rating: 4, sentAt, now: NOW })).toBe(false);
  });

  it('stays quiet for an email older than two days', () => {
    expect(
      shouldNotifyLowReview({
        rating: 1,
        sentAt: '2026-12-05T20:00:00.000Z',
        now: NOW,
      }),
    ).toBe(false);
  });
});
