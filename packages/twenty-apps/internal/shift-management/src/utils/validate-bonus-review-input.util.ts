import { type AppReviewRow } from '../types/app-review-row';
import { isRealIsoDate } from './is-real-iso-date.util';
import {
  isWebUrl,
  normalizeShopDomain,
} from './validate-bonus-item-input.util';

export type BonusReviewBody = {
  reviewId?: unknown;
  csMemberId?: unknown;
  bonusDecision?: unknown;
  isDeductionExempt?: unknown;
  appName?: unknown;
  storeName?: unknown;
  shopDomain?: unknown;
  rating?: unknown;
  body?: unknown;
  publishedOn?: unknown;
  reviewUrl?: unknown;
};

type Result =
  | { ok: true; data: Partial<Omit<AppReviewRow, 'id'>> }
  | { ok: false; error: string };

const DECISIONS: readonly unknown[] = [null, 'DUPLICATE', 'NO_CS'];
const REVIEW_ID_PATTERN = /\/reviews\/(\d+)/;
const MAX_RATING = 5;

const readText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

// Only the keys the caller sent change. A CS and a "counts for nobody" mark
// exclude each other, so setting one clears the other.
export const readBonusReviewPatch = (body: BonusReviewBody): Result => {
  const data: Partial<Omit<AppReviewRow, 'id'>> = {};

  if (body.appName !== undefined) {
    const appName = readText(body.appName);

    if (appName === null) {
      return { ok: false, error: 'Choose the app.' };
    }

    data.appName = appName;
  }

  if (body.isDeductionExempt !== undefined) {
    if (typeof body.isDeductionExempt !== 'boolean') {
      return { ok: false, error: 'isDeductionExempt must be true or false.' };
    }

    data.isDeductionExempt = body.isDeductionExempt;
  }

  if (body.bonusDecision !== undefined) {
    if (!DECISIONS.includes(body.bonusDecision)) {
      return { ok: false, error: 'Unknown choice for this review.' };
    }

    data.bonusDecision = body.bonusDecision as string | null;
    data.csMemberId = null;
  }

  if (body.csMemberId !== undefined) {
    data.csMemberId = readText(body.csMemberId);

    if (data.csMemberId !== null) {
      data.bonusDecision = null;
    }
  }

  return Object.keys(data).length === 0
    ? { ok: false, error: 'There is nothing to save.' }
    : { ok: true, data };
};

// A review typed by hand, for one whose email never reached the CRM. The id in
// its link lets a late email update this row instead of adding a second one.
export const readManualReview = (
  body: BonusReviewBody,
  today: string,
): Result => {
  const { rating, publishedOn } = body;
  const appName = readText(body.appName);
  const storeName = readText(body.storeName);
  const reviewUrl = readText(body.reviewUrl);

  if (appName === null || storeName === null) {
    return { ok: false, error: 'Enter the app and the store.' };
  }

  if (
    typeof rating !== 'number' ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > MAX_RATING
  ) {
    return { ok: false, error: 'Choose 1 to 5 stars.' };
  }

  if (!isRealIsoDate(publishedOn) || publishedOn > today) {
    return { ok: false, error: 'Choose a date, today or earlier.' };
  }

  if (reviewUrl !== null && !isWebUrl(reviewUrl)) {
    return {
      ok: false,
      error: 'The review link must start with http:// or https://.',
    };
  }

  return {
    ok: true,
    data: {
      appName,
      storeName,
      shopDomain: normalizeShopDomain(readText(body.shopDomain)),
      rating,
      originalRating: rating,
      body: readText(body.body),
      publishedAt: new Date(`${publishedOn}T12:00:00+07:00`).toISOString(),
      reviewUrl,
      externalId: reviewUrl?.match(REVIEW_ID_PATTERN)?.[1] ?? null,
      isUpdate: false,
      csMemberId: readText(body.csMemberId),
    },
  };
};
