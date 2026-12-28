import {
  LOW_REVIEW_MAX_RATING,
  LOW_REVIEW_NOTIFY_MAX_AGE_HOURS,
} from '../constants/query-limits';
import { type PlannedNotification } from '../types/planned-notification';
import { type ParsedReview } from './parse-review-email.util';

const LOW_REVIEW_NOTIFICATION_KIND = 'LOW_REVIEW';

const MILLISECONDS_PER_HOUR = 3_600_000;

// A new review of 3 stars or fewer, whose email is recent: re-reading old
// emails (Đồng bộ ngay) must not page the managers again for each of them.
export const shouldNotifyLowReview = ({
  rating,
  sentAt,
  now,
}: {
  rating: number;
  sentAt: string;
  now: Date;
}): boolean =>
  rating <= LOW_REVIEW_MAX_RATING &&
  now.getTime() - Date.parse(sentAt) <=
    LOW_REVIEW_NOTIFY_MAX_AGE_HOURS * MILLISECONDS_PER_HOUR;

// The managers' notice for a new low-rated review (spec 8). The text is
// Vietnamese and built here, so the bell and Mattermost read the same.
export const buildLowReviewNotification = (
  review: Pick<
    ParsedReview,
    | 'externalId'
    | 'storeName'
    | 'shopDomain'
    | 'rating'
    | 'body'
    | 'appName'
    | 'reviewUrl'
  >,
): PlannedNotification => ({
  kind: LOW_REVIEW_NOTIFICATION_KIND,
  title: `Review mới ${review.rating}★ từ ${review.storeName}`,
  body: [
    review.body === ''
      ? 'Khách chỉ chấm sao, không viết nội dung.'
      : review.body,
    [review.appName, review.shopDomain]
      .filter((part) => part !== '')
      .join(' · '),
    `Xem trên App Store: ${review.reviewUrl}`,
  ].join('\n'),
  link: '#tab=reviews',
  recipients: 'MANAGERS',
  includeCtvGroup: false,
  dedupeKey: `review:${review.externalId}`,
  actorMemberId: null,
});
