import {
  REVIEW_MEDIUM_MAX_LENGTH,
  REVIEW_MEDIUM_MIN_LENGTH,
} from '../constants/bonus-rules';
import { type AppReviewRow } from '../types/app-review-row';
import {
  type MemberReviewCounts,
  type PerformanceReviewStats,
  type ReviewCounts,
} from '../types/performance';
import { getReviewBonusDate } from './compute-bonus-month.util';

const MONTHS_PER_YEAR = 12;
const FIVE_STARS = 5;
const DUPLICATE_DECISION = 'DUPLICATE';

const buildEmptyMonths = (): number[] =>
  Array.from({ length: MONTHS_PER_YEAR }, () => 0);

const buildEmptyCounts = (): ReviewCounts => ({
  ratings: Object.fromEntries(
    [5, 4, 3, 2, 1].map((rating) => [String(rating), buildEmptyMonths()]),
  ),
  short: buildEmptyMonths(),
  medium: buildEmptyMonths(),
  long: buildEmptyMonths(),
});

const readLengthKey = (body: string | null): 'short' | 'medium' | 'long' => {
  const { length } = body ?? '';

  if (length < REVIEW_MEDIUM_MIN_LENGTH) {
    return 'short';
  }

  return length <= REVIEW_MEDIUM_MAX_LENGTH ? 'medium' : 'long';
};

export const sumMonths = (months: number[]): number =>
  months.reduce((total, count) => total + count, 0);

// One year of reviews counted per month, for the team and for each CS.
export const buildReviewStats = ({
  reviews,
  year,
  memberNameById,
}: {
  reviews: AppReviewRow[];
  year: number;
  memberNameById: Map<string, string | null>;
}): Pick<PerformanceReviewStats, 'team' | 'members'> => {
  const team = buildEmptyCounts();
  const countsByMemberId = new Map<string | null, ReviewCounts>();

  for (const review of reviews) {
    const date = getReviewBonusDate(review);
    const months = team.ratings[String(review.rating)];

    if (
      date === null ||
      months === undefined ||
      Number(date.slice(0, 4)) !== year ||
      review.bonusDecision === DUPLICATE_DECISION
    ) {
      continue;
    }

    const monthIndex = Number(date.slice(5, 7)) - 1;
    const lengthKey = readLengthKey(review.body);
    const memberCounts =
      countsByMemberId.get(review.csMemberId) ?? buildEmptyCounts();

    countsByMemberId.set(review.csMemberId, memberCounts);
    months[monthIndex] += 1;
    team[lengthKey][monthIndex] += 1;
    memberCounts.ratings[String(review.rating)][monthIndex] += 1;

    if (review.rating === FIVE_STARS) {
      memberCounts[lengthKey][monthIndex] += 1;
    }
  }

  const readFiveStarTotal = (counts: ReviewCounts): number =>
    sumMonths(counts.ratings[String(FIVE_STARS)]);

  return {
    team,
    members: [...countsByMemberId]
      .map(
        ([memberId, counts]): MemberReviewCounts => ({
          ...counts,
          memberId,
          memberName:
            memberId === null ? null : (memberNameById.get(memberId) ?? null),
        }),
      )
      .sort(
        (left, right) =>
          Number(left.memberId === null) - Number(right.memberId === null) ||
          readFiveStarTotal(right) - readFiveStarTotal(left),
      ),
  };
};
