import { type AppReviewRow } from '../types/app-review-row';
import { diffChangedFields } from './diff-changed-fields.util';
import { type ParsedReview } from './parse-review-email.util';

export type AppReviewMessage = { id: string; sentAt: string };

export type ReviewEmail = { review: ParsedReview; message: AppReviewMessage };

export type AppReviewWritePlan =
  // `firstEmail` is the oldest email: the review as it was first published.
  | { kind: 'create'; data: Record<string, unknown>; firstEmail: ReviewEmail }
  | { kind: 'update'; id: string; data: Record<string, unknown> }
  | { kind: 'none' };

type ReviewState = {
  appName: string;
  storeName: string;
  shopDomain: string;
  rating: number;
  body: string | null;
  reviewUrl: string;
  isUpdate: boolean;
  publishedAt: string | null;
  // The email the fields above were last written from.
  lastEmailAt: string | null;
  crispMessageId: string | null;
  // Stars of the publish email; null when only updates were ever read.
  originalRating: number | null;
  // When the stars crossed 5★; null counts the review at publishedAt.
  ratingCountedAt: string | null;
};

const FIVE_STARS = 5;

const crossesFiveStars = (before: number, after: number): boolean =>
  (before === FIVE_STARS) !== (after === FIVE_STARS);

// The API hands dates back in its own ISO format.
const toIso = (value: string | null): string | null =>
  value === null ? null : new Date(value).toISOString();

const isAfter = (
  email: { sentAt: string; id: string },
  marker: { sentAt: string | null; id: string | null },
): boolean =>
  marker.sentAt === null ||
  Date.parse(email.sentAt) > Date.parse(marker.sentAt) ||
  (Date.parse(email.sentAt) === Date.parse(marker.sentAt) &&
    email.id > (marker.id ?? ''));

const readStateOfRow = (row: AppReviewRow): ReviewState => ({
  appName: row.appName ?? '',
  storeName: row.storeName ?? '',
  shopDomain: row.shopDomain ?? '',
  rating: row.rating ?? 0,
  body: row.body,
  reviewUrl: row.reviewUrl ?? '',
  isUpdate: row.isUpdate,
  publishedAt: toIso(row.publishedAt),
  lastEmailAt: toIso(row.lastEmailAt ?? row.publishedAt),
  crispMessageId: row.crispMessageId,
  originalRating: row.originalRating,
  ratingCountedAt: toIso(row.ratingCountedAt),
});

const readStateOfEmail = ({ review, message }: ReviewEmail): ReviewState => ({
  appName: review.appName,
  storeName: review.storeName,
  shopDomain: review.shopDomain,
  rating: review.rating,
  // The API reads an empty text back as null.
  body: review.body === '' ? null : review.body,
  reviewUrl: review.reviewUrl,
  isUpdate: review.isUpdate,
  publishedAt: toIso(message.sentAt),
  lastEmailAt: toIso(message.sentAt),
  crispMessageId: message.id,
  originalRating: review.isUpdate ? null : review.rating,
  ratingCountedAt: null,
});

// An email without a title only guesses the app, so it never replaces one
// already stored (a manager may have picked it).
const mergeAppName = (state: ReviewState, { review }: ReviewEmail): string =>
  review.listingName === '' && state.appName !== ''
    ? state.appName
    : review.appName;

// The email that wrote the row, or an update newer than it, refreshes the row.
// An update that parsed to no text keeps the stored text. Any other email
// changes nothing but an earlier publish time, so an older email never undoes
// a newer one.
const applyEmail = (state: ReviewState, email: ReviewEmail): ReviewState => {
  const { review, message } = email;
  const isSameEmail = state.crispMessageId === message.id;
  const isNewerUpdate =
    review.isUpdate &&
    isAfter(message, { sentAt: state.lastEmailAt, id: state.crispMessageId });

  if (isSameEmail || isNewerUpdate) {
    const emailState = readStateOfEmail(email);

    return {
      ...state,
      ...emailState,
      appName: mergeAppName(state, email),
      originalRating: state.originalRating ?? emailState.originalRating,
      ratingCountedAt:
        !isSameEmail && crossesFiveStars(state.rating, review.rating)
          ? toIso(message.sentAt)
          : state.ratingCountedAt,
      body:
        review.isUpdate && review.body === '' ? state.body : emailState.body,
      isUpdate: review.isUpdate || state.isUpdate,
      publishedAt: state.publishedAt,
    };
  }

  const sentAt = toIso(message.sentAt);
  const withOriginal =
    review.isUpdate || state.originalRating !== null
      ? state
      : { ...state, originalRating: review.rating };

  return state.publishedAt === null ||
    (sentAt !== null && Date.parse(sentAt) < Date.parse(state.publishedAt))
    ? { ...withOriginal, publishedAt: sentAt }
    : withOriginal;
};

// Rows updated before the star history existed: the last update is the only
// crossing left to date.
const fillRatingCountedAt = (state: ReviewState): ReviewState =>
  state.isUpdate &&
  state.ratingCountedAt === null &&
  state.originalRating !== null &&
  crossesFiveStars(state.originalRating, state.rating)
    ? { ...state, ratingCountedAt: state.lastEmailAt }
    : state;

// What the emails of ONE review (one externalId) decide to store, given the
// row stored for it (null when none). The emails are folded oldest to newest
// into one state that is compared with the row once, so rereading any set of
// emails, in any run, writes nothing, and a stored row is never moved back by
// an older email.
export const planAppReviewWrite = ({
  emails,
  existing,
}: {
  emails: ReviewEmail[];
  existing: AppReviewRow | null;
}): AppReviewWritePlan => {
  const sorted = [...emails].sort(
    (left, right) =>
      Date.parse(left.message.sentAt) - Date.parse(right.message.sentAt) ||
      left.message.id.localeCompare(right.message.id),
  );

  if (sorted.length === 0) {
    return { kind: 'none' };
  }

  const [firstEmail, ...laterEmails] = sorted;
  const before = existing === null ? null : readStateOfRow(existing);
  const after = fillRatingCountedAt(
    (before === null ? laterEmails : sorted).reduce(
      applyEmail,
      before ?? readStateOfEmail(firstEmail),
    ),
  );

  if (existing === null) {
    return {
      kind: 'create',
      data: { ...after, externalId: firstEmail.review.externalId },
      firstEmail,
    };
  }

  const { newValue } = diffChangedFields(readStateOfRow(existing), after);

  return Object.keys(newValue).length === 0
    ? { kind: 'none' }
    : { kind: 'update', id: existing.id, data: newValue };
};
