import { LOW_REVIEW_MAX_RATING } from '../../../../constants/query-limits';
import { type ReviewView } from '../../../../types/reviews-screen-overview';
import {
  isLowReviewRating,
  matchesReviewRating,
  matchesReviewSearch,
} from '../../../../utils/build-reviews-overview.util';
import { type ReviewRatingFilter } from '../../../../utils/read-reviews-query.util';

export const REVIEW_RATING_FILTERS = ['ALL', '5', '4', 'LOW'] as const;

export type ReviewRatingFilterValue = (typeof REVIEW_RATING_FILTERS)[number];

const STAR_COUNT = 5;

export const isLowReview = isLowReviewRating;

const toRatingFilter = (value: ReviewRatingFilterValue): ReviewRatingFilter => {
  switch (value) {
    case 'ALL':
      return { kind: 'ALL' };
    case 'LOW':
      return { kind: 'LOW', maxRating: LOW_REVIEW_MAX_RATING };
    default:
      return { kind: 'EXACT', rating: Number(value) };
  }
};

// The month list is loaded once; stars and search narrow it as the user types.
export const filterReviews = ({
  reviews,
  rating,
  search,
}: {
  reviews: ReviewView[];
  rating: ReviewRatingFilterValue;
  search: string;
}): ReviewView[] => {
  const ratingFilter = toRatingFilter(rating);

  return reviews.filter(
    (review) =>
      matchesReviewRating(review, ratingFilter) &&
      matchesReviewSearch(review, search),
  );
};

export type DistributionBar = {
  rating: number;
  count: number;
  // Of the month's rated reviews.
  percent: number;
  isLow: boolean;
};

export const readDistributionBars = (
  distribution: { rating: number; count: number }[],
): DistributionBar[] => {
  const total = distribution.reduce((sum, entry) => sum + entry.count, 0);

  return distribution.map((entry) => ({
    ...entry,
    percent: total === 0 ? 0 : Math.round((entry.count / total) * 100),
    isLow: isLowReview(entry.rating),
  }));
};

// '★★★☆☆'; a rating outside 0..5 is clamped.
export const readStars = (rating: number | null): string => {
  const filled = Math.max(0, Math.min(STAR_COUNT, Math.round(rating ?? 0)));

  return `${'★'.repeat(filled)}${'☆'.repeat(STAR_COUNT - filled)}`;
};
