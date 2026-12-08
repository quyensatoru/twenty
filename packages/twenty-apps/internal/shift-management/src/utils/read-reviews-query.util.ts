import { LOW_REVIEW_MAX_RATING } from '../constants/query-limits';
import { getIctMonthValue } from './shift-calendar.util';
import {
  getMonthInstantRange,
  readTimesheetMonth,
} from './timesheet-month.util';

const ALL = 'ALL';
const LOW = 'LOW';
const STARS_PATTERN = /^[1-5]$/;

export type ReviewRatingFilter =
  | { kind: 'ALL' }
  // This many stars or fewer.
  | { kind: 'LOW'; maxRating: number }
  | { kind: 'EXACT'; rating: number };

export type ReviewsQuery = {
  month: string;
  // The month as UTC instants: [startsAt, endsAt).
  startsAt: string;
  endsAt: string;
  // Null for every app.
  appName: string | null;
  rating: ReviewRatingFilter;
  search: string;
};

const readRatingFilter = (value: string): ReviewRatingFilter | null => {
  if (value === '' || value === ALL) {
    return { kind: 'ALL' };
  }

  if (value === LOW) {
    return { kind: 'LOW', maxRating: LOW_REVIEW_MAX_RATING };
  }

  return STARS_PATTERN.test(value)
    ? { kind: 'EXACT', rating: Number(value) }
    : null;
};

// `month` defaults to the current ICT month; `app` and `rating` accept ALL or
// nothing for no filter, `rating` also LOW (3★ trở xuống) or 1 to 5.
export const readReviewsQuery = (
  query: { month?: string; app?: string; rating?: string; search?: string },
  now: Date,
): { ok: true; value: ReviewsQuery } | { ok: false; error: string } => {
  const monthRequest = readTimesheetMonth(query.month, getIctMonthValue(now));

  if (!monthRequest.ok) {
    return monthRequest;
  }

  const rating = readRatingFilter((query.rating ?? '').trim());

  if (rating === null) {
    return {
      ok: false,
      error: 'rating must be ALL, LOW or a number from 1 to 5.',
    };
  }

  const appName = (query.app ?? '').trim();

  return {
    ok: true,
    value: {
      month: monthRequest.month,
      ...getMonthInstantRange(monthRequest.month),
      appName: appName === '' || appName === ALL ? null : appName,
      rating,
      search: (query.search ?? '').trim(),
    },
  };
};
