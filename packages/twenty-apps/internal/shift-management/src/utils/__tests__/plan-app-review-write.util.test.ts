import { describe, expect, it } from 'vitest';

import { type AppReviewRow } from '../../types/app-review-row';
import { type ParsedReview } from '../parse-review-email.util';
import {
  planAppReviewWrite,
  type ReviewEmail,
} from '../plan-app-review-write.util';

const REVIEW: ParsedReview = {
  appName: 'MIDA',
  listingName: 'MIDA Replay, Heatmap & Insight',
  storeName: 'Blue Kettle',
  shopDomain: 'blue-kettle.myshopify.com',
  rating: 2,
  body: 'Too slow.',
  isUpdate: false,
  externalId: '2452669',
  reviewUrl: 'https://apps.shopify.com/partner/reviews/2452669',
};

const email = (
  id: string,
  sentAt: string,
  patch: Partial<ParsedReview> = {},
): ReviewEmail => ({
  review: { ...REVIEW, ...patch },
  message: { id, sentAt },
});

const ORIGINAL = email('message-1', '2026-12-05T20:18:26.184Z');
const UPDATE_1 = email('message-2', '2026-12-06T09:00:00.000Z', {
  isUpdate: true,
  rating: 4,
  body: 'Better.',
});
const UPDATE_2 = email('message-3', '2026-12-07T09:00:00.000Z', {
  isUpdate: true,
  rating: 5,
  body: 'Fixed, thanks.',
});
const UPDATE_3 = email('message-4', '2026-12-08T09:00:00.000Z', {
  isUpdate: true,
  rating: 3,
  body: 'Slow again.',
});

const STORED: AppReviewRow = {
  id: 'review-1',
  appName: 'MIDA',
  externalId: '2452669',
  storeName: 'Blue Kettle',
  shopDomain: 'blue-kettle.myshopify.com',
  rating: 2,
  body: 'Too slow.',
  isUpdate: false,
  publishedAt: ORIGINAL.message.sentAt,
  lastEmailAt: ORIGINAL.message.sentAt,
  reviewUrl: 'https://apps.shopify.com/partner/reviews/2452669',
  crispMessageId: 'message-1',
  originalRating: 2,
  ratingCountedAt: null,
  removedAt: null,
  csMemberId: null,
  bonusDecision: null,
  isDeductionExempt: false,
};

// The row after the original and both updates were applied.
const STORED_AFTER_UPDATE_2: AppReviewRow = {
  ...STORED,
  rating: 5,
  body: 'Fixed, thanks.',
  isUpdate: true,
  lastEmailAt: UPDATE_2.message.sentAt,
  crispMessageId: 'message-3',
  ratingCountedAt: UPDATE_2.message.sentAt,
};

describe('planAppReviewWrite', () => {
  it('creates a review no row exists for', () => {
    expect(planAppReviewWrite({ emails: [ORIGINAL], existing: null })).toEqual({
      kind: 'create',
      data: {
        appName: 'MIDA',
        externalId: '2452669',
        storeName: 'Blue Kettle',
        shopDomain: 'blue-kettle.myshopify.com',
        rating: 2,
        body: 'Too slow.',
        isUpdate: false,
        publishedAt: '2026-12-05T20:18:26.184Z',
        lastEmailAt: '2026-12-05T20:18:26.184Z',
        reviewUrl: 'https://apps.shopify.com/partner/reviews/2452669',
        crispMessageId: 'message-1',
        originalRating: 2,
        ratingCountedAt: null,
      },
      firstEmail: ORIGINAL,
    });
  });

  it('marks a review created from an update email', () => {
    expect(
      planAppReviewWrite({ emails: [UPDATE_1], existing: null }),
    ).toMatchObject({ kind: 'create', data: { isUpdate: true, rating: 4 } });
  });

  it('creates one row holding the newest values when the batch has the original and its updates', () => {
    const plan = planAppReviewWrite({
      emails: [UPDATE_2, ORIGINAL, UPDATE_1],
      existing: null,
    });

    expect(plan).toMatchObject({
      kind: 'create',
      data: {
        rating: 5,
        body: 'Fixed, thanks.',
        isUpdate: true,
        publishedAt: ORIGINAL.message.sentAt,
        lastEmailAt: UPDATE_2.message.sentAt,
        crispMessageId: 'message-3',
      },
      firstEmail: ORIGINAL,
    });
  });

  it('writes nothing when the same email is read again', () => {
    expect(
      planAppReviewWrite({ emails: [ORIGINAL], existing: STORED }),
    ).toEqual({ kind: 'none' });
  });

  it('lets an update email overwrite rating and body and keeps the month', () => {
    expect(
      planAppReviewWrite({ emails: [UPDATE_1], existing: STORED }),
    ).toEqual({
      kind: 'update',
      id: 'review-1',
      data: {
        rating: 4,
        body: 'Better.',
        isUpdate: true,
        lastEmailAt: UPDATE_1.message.sentAt,
        crispMessageId: 'message-2',
      },
    });
  });

  it('applies the newest of several updates in one write', () => {
    expect(
      planAppReviewWrite({
        emails: [ORIGINAL, UPDATE_1, UPDATE_2],
        existing: STORED,
      }),
    ).toEqual({
      kind: 'update',
      id: 'review-1',
      data: {
        rating: 5,
        body: 'Fixed, thanks.',
        isUpdate: true,
        lastEmailAt: UPDATE_2.message.sentAt,
        crispMessageId: 'message-3',
        ratingCountedAt: UPDATE_2.message.sentAt,
      },
    });
  });

  it('writes nothing when the original and all its updates are read again', () => {
    expect(
      planAppReviewWrite({
        emails: [ORIGINAL, UPDATE_1, UPDATE_2],
        existing: STORED_AFTER_UPDATE_2,
      }),
    ).toEqual({ kind: 'none' });
    expect(
      planAppReviewWrite({
        emails: [UPDATE_2, UPDATE_1, ORIGINAL],
        existing: STORED_AFTER_UPDATE_2,
      }),
    ).toEqual({ kind: 'none' });
  });

  it('never moves the row back when a run sees only an older update', () => {
    expect(
      planAppReviewWrite({
        emails: [UPDATE_1],
        existing: STORED_AFTER_UPDATE_2,
      }),
    ).toEqual({ kind: 'none' });
    expect(
      planAppReviewWrite({
        emails: [ORIGINAL],
        existing: STORED_AFTER_UPDATE_2,
      }),
    ).toEqual({ kind: 'none' });
  });

  it('writes one update for a fresh update among emails already applied', () => {
    const expected = {
      kind: 'update',
      id: 'review-1',
      data: {
        rating: 3,
        body: 'Slow again.',
        lastEmailAt: UPDATE_3.message.sentAt,
        crispMessageId: 'message-4',
        ratingCountedAt: UPDATE_3.message.sentAt,
      },
    };

    expect(
      planAppReviewWrite({
        emails: [UPDATE_3],
        existing: STORED_AFTER_UPDATE_2,
      }),
    ).toEqual(expected);
    expect(
      planAppReviewWrite({
        emails: [ORIGINAL, UPDATE_1, UPDATE_2, UPDATE_3],
        existing: STORED_AFTER_UPDATE_2,
      }),
    ).toEqual(expected);
  });

  it('keeps the stored body when an update email parsed to no text', () => {
    expect(
      planAppReviewWrite({
        emails: [
          email('message-2', UPDATE_1.message.sentAt, {
            isUpdate: true,
            rating: 4,
            body: '',
          }),
        ],
        existing: STORED,
      }),
    ).toEqual({
      kind: 'update',
      id: 'review-1',
      data: {
        rating: 4,
        isUpdate: true,
        lastEmailAt: UPDATE_1.message.sentAt,
        crispMessageId: 'message-2',
      },
    });
  });

  it('writes nothing when an update email with no text is read again', () => {
    expect(
      planAppReviewWrite({
        emails: [
          email('message-2', UPDATE_1.message.sentAt, {
            isUpdate: true,
            body: '',
          }),
        ],
        existing: {
          ...STORED,
          isUpdate: true,
          lastEmailAt: UPDATE_1.message.sentAt,
          crispMessageId: 'message-2',
        },
      }),
    ).toEqual({ kind: 'none' });
  });

  it('only lowers publishedAt when the original arrives after the update that created the row', () => {
    expect(
      planAppReviewWrite({
        emails: [ORIGINAL],
        existing: {
          ...STORED,
          rating: 4,
          body: 'Better.',
          isUpdate: true,
          publishedAt: UPDATE_1.message.sentAt,
          lastEmailAt: UPDATE_1.message.sentAt,
          crispMessageId: 'message-2',
        },
      }),
    ).toEqual({
      kind: 'update',
      id: 'review-1',
      data: { publishedAt: ORIGINAL.message.sentAt },
    });
  });

  it('ignores a duplicate publish email of a stored review', () => {
    expect(
      planAppReviewWrite({
        emails: [email('message-9', '2026-12-06T09:00:00.000Z', { rating: 1 })],
        existing: STORED,
      }),
    ).toEqual({ kind: 'none' });
  });

  it('refreshes a stored review whose email parses differently now', () => {
    expect(
      planAppReviewWrite({
        emails: [
          email('message-1', ORIGINAL.message.sentAt, { appName: 'FRAUD' }),
        ],
        existing: STORED,
      }),
    ).toEqual({ kind: 'update', id: 'review-1', data: { appName: 'FRAUD' } });
  });

  it('compares times, not their spelling', () => {
    expect(
      planAppReviewWrite({
        emails: [ORIGINAL],
        existing: {
          ...STORED,
          publishedAt: '2026-12-05T20:18:26.184+00:00',
          lastEmailAt: '2026-12-06T03:18:26.184+07:00',
        },
      }),
    ).toEqual({ kind: 'none' });
  });

  it('keeps the first stars and dates the moment the review reached 5★', () => {
    expect(
      planAppReviewWrite({
        emails: [ORIGINAL, UPDATE_1, UPDATE_2],
        existing: null,
      }),
    ).toMatchObject({
      data: { originalRating: 2, ratingCountedAt: UPDATE_2.message.sentAt },
    });
  });

  it('fills the star history of a row updated before it was kept', () => {
    expect(
      planAppReviewWrite({
        emails: [ORIGINAL, UPDATE_2],
        existing: {
          ...STORED_AFTER_UPDATE_2,
          originalRating: null,
          ratingCountedAt: null,
        },
      }),
    ).toEqual({
      kind: 'update',
      id: 'review-1',
      data: { originalRating: 2, ratingCountedAt: UPDATE_2.message.sentAt },
    });
  });

  it('never replaces the stored app with a guess from an email without a title', () => {
    expect(
      planAppReviewWrite({
        emails: [
          email('message-1', ORIGINAL.message.sentAt, {
            appName: '',
            listingName: '',
          }),
        ],
        existing: { ...STORED, appName: 'FRAUD' },
      }),
    ).toEqual({ kind: 'none' });
  });

  it('does nothing without emails', () => {
    expect(planAppReviewWrite({ emails: [], existing: STORED })).toEqual({
      kind: 'none',
    });
  });
});
