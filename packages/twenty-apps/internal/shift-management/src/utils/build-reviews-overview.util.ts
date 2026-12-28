import { LOW_REVIEW_MAX_RATING } from '../constants/query-limits';
import { type AppReviewRow } from '../types/app-review-row';
import { type ReviewRatingFilter } from './read-reviews-query.util';

const STAR_LEVELS = [5, 4, 3, 2, 1] as const;

export type ReviewView = Omit<
  AppReviewRow,
  | 'crispMessageId'
  | 'lastEmailAt'
  | 'originalRating'
  | 'ratingCountedAt'
  | 'removedAt'
  | 'csMemberId'
  | 'bonusDecision'
  | 'isDeductionExempt'
>;

export type ReviewsOverview = {
  summary: {
    total: number;
    // Null when the month has no review.
    averageRating: number | null;
    lowCount: number;
    // One entry per star level, 5 down to 1.
    distribution: { rating: number; count: number }[];
  };
  reviews: ReviewView[];
};

const readRating = (review: AppReviewRow): number => review.rating ?? 0;

type MatchableReview = Pick<
  AppReviewRow,
  'rating' | 'storeName' | 'shopDomain' | 'body'
>;

// Shared with the reviews screen, which filters the loaded month on the client.
// An unrated review is not low, as in the lowCount card.
export const isLowReviewRating = (rating: number | null): boolean =>
  rating !== null && rating <= LOW_REVIEW_MAX_RATING;

export const matchesReviewRating = (
  review: MatchableReview,
  filter: ReviewRatingFilter,
): boolean => {
  switch (filter.kind) {
    case 'ALL':
      return true;
    case 'LOW':
      return review.rating !== null && review.rating <= filter.maxRating;
    case 'EXACT':
      return review.rating === filter.rating;
  }
};

export const matchesReviewSearch = (
  review: MatchableReview,
  search: string,
): boolean => {
  const needle = search.trim().toLowerCase();

  return (
    needle === '' ||
    [review.storeName, review.shopDomain, review.body].some(
      (text) => text !== null && text.toLowerCase().includes(needle),
    )
  );
};

const toView = (review: AppReviewRow): ReviewView => ({
  id: review.id,
  appName: review.appName,
  externalId: review.externalId,
  storeName: review.storeName,
  shopDomain: review.shopDomain,
  rating: review.rating,
  body: review.body,
  isUpdate: review.isUpdate,
  publishedAt: review.publishedAt,
  reviewUrl: review.reviewUrl,
});

const readPublishedTime = (review: AppReviewRow): number =>
  review.publishedAt === null ? 0 : Date.parse(review.publishedAt);

// The cards and the star distribution describe the month and app the screen
// asked for; the rating and search filters narrow only the list below them.
export const buildReviewsOverview = ({
  reviews,
  rating,
  search,
}: {
  reviews: AppReviewRow[];
  rating: ReviewRatingFilter;
  search: string;
}): ReviewsOverview => {
  const ratedReviews = reviews.filter((review) => review.rating !== null);
  const ratingSum = ratedReviews.reduce(
    (sum, review) => sum + readRating(review),
    0,
  );

  return {
    summary: {
      total: reviews.length,
      averageRating:
        ratedReviews.length === 0
          ? null
          : Math.round((ratingSum / ratedReviews.length) * 100) / 100,
      lowCount: ratedReviews.filter((review) =>
        isLowReviewRating(review.rating),
      ).length,
      distribution: STAR_LEVELS.map((level) => ({
        rating: level,
        count: ratedReviews.filter((review) => readRating(review) === level)
          .length,
      })),
    },
    reviews: reviews
      .filter(
        (review) =>
          matchesReviewRating(review, rating) &&
          matchesReviewSearch(review, search),
      )
      .sort(
        (left, right) =>
          readPublishedTime(right) - readPublishedTime(left) ||
          right.id.localeCompare(left.id),
      )
      .map(toView),
  };
};
