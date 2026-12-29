import { REVIEW_LOOKUP_BATCH_SIZE } from '../../constants/query-limits';
import { APP_REVIEW_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type AppReviewRow } from '../../types/app-review-row';
import { type CrispMessageRow } from '../../types/crisp-message-row';
import {
  buildLowReviewNotification,
  shouldNotifyLowReview,
} from '../../utils/build-low-review-notification.util';
import {
  parseReviewEmail,
  parseReviewRemovalEmail,
  type ReviewRemoval,
} from '../../utils/parse-review-email.util';
import {
  planAppReviewWrite,
  type ReviewEmail,
} from '../../utils/plan-app-review-write.util';
import { MILLISECONDS_PER_DAY } from '../../utils/shift-time.util';
import { listAllPages } from './list-all-pages.util';
import { notify } from './notify.util';

// The sheet dates a review by the day someone copied it.
const SAME_REVIEW_DAYS = 3;

export type AppReviewSyncSummary = {
  // Review emails found among the messages.
  reviews: number;
  created: number;
  updated: number;
  removed: number;
  notified: number;
};

const listStoredReviews = async (
  client: ApiClient,
  externalIds: string[],
): Promise<AppReviewRow[]> => {
  const rows: AppReviewRow[] = [];

  for (
    let start = 0;
    start < externalIds.length;
    start += REVIEW_LOOKUP_BATCH_SIZE
  ) {
    rows.push(
      ...(await listAllPages<AppReviewRow>({
        client,
        queryName: 'appReviews',
        filter: {
          externalId: {
            in: externalIds.slice(start, start + REVIEW_LOOKUP_BATCH_SIZE),
          },
        },
        orderBy: [{ id: 'AscNullsLast' }],
        selection: APP_REVIEW_SELECTION,
      })),
    );
  }

  return rows;
};

// Oldest email first, so an update lands after the review it changes.
const readReviewEmails = (messages: CrispMessageRow[]): ReviewEmail[] => {
  const emails = new Map<string, ReviewEmail>();

  for (const message of messages) {
    const review = parseReviewEmail(message.text);

    if (review !== null) {
      emails.set(message.id, {
        review,
        message: {
          id: message.id,
          sentAt: message.sentAt ?? message.createdAt,
        },
      });
    }
  }

  return [...emails.values()].sort(
    (left, right) =>
      Date.parse(left.message.sentAt) - Date.parse(right.message.sentAt) ||
      left.message.id.localeCompare(right.message.id),
  );
};

const updateReview = async (
  client: ApiClient,
  id: string,
  data: Record<string, unknown>,
): Promise<AppReviewRow> => {
  const { updateAppReview } = (await client.mutation({
    updateAppReview: { __args: { id, data }, ...APP_REVIEW_SELECTION },
  })) as { updateAppReview: AppReviewRow };

  return updateAppReview;
};

// The unique index on externalId refuses the second of two concurrent creates
// (the cron and "Đồng bộ ngay"); that call gets the winner's row back.
const createReview = async (
  client: ApiClient,
  externalId: string,
  data: Record<string, unknown>,
): Promise<{ row: AppReviewRow; isNew: boolean }> => {
  try {
    const { createAppReview } = (await client.mutation({
      createAppReview: { __args: { data }, ...APP_REVIEW_SELECTION },
    })) as { createAppReview: AppReviewRow };

    return { row: createAppReview, isNew: true };
  } catch (error) {
    const [stored] = await listStoredReviews(client, [externalId]);

    if (stored === undefined) {
      throw error;
    }

    return { row: stored, isNew: false };
  }
};

// Reviews copied from the old sheet have no Shopify id, so an email about one
// takes over that store's row instead of adding the review a second time.
const findReviewWithoutId = async (
  client: ApiClient,
  { review, message }: ReviewEmail,
): Promise<AppReviewRow | null> =>
  (
    await listAllPages<AppReviewRow>({
      client,
      queryName: 'appReviews',
      filter: { shopDomain: { eq: review.shopDomain } },
      orderBy: [{ publishedAt: 'DescNullsLast' }, { id: 'DescNullsLast' }],
      selection: APP_REVIEW_SELECTION,
    })
  ).find(
    (row) =>
      (row.externalId ?? '') === '' &&
      ((row.appName ?? '') === '' ||
        review.appName === '' ||
        row.appName === review.appName) &&
      row.publishedAt !== null &&
      (review.isUpdate
        ? Date.parse(row.publishedAt) <= Date.parse(message.sentAt)
        : Math.abs(Date.parse(row.publishedAt) - Date.parse(message.sentAt)) <=
          SAME_REVIEW_DAYS * MILLISECONDS_PER_DAY),
  ) ?? null;

// The email names the store and the app only, so it lands on that store's
// newest review that was still up when the email came.
const markReviewRemoved = async (
  client: ApiClient,
  removal: ReviewRemoval,
  sentAt: string,
): Promise<boolean> => {
  const rows = (
    await listAllPages<AppReviewRow>({
      client,
      queryName: 'appReviews',
      filter: { shopDomain: { eq: removal.shopDomain } },
      orderBy: [{ publishedAt: 'DescNullsLast' }, { id: 'DescNullsLast' }],
      selection: APP_REVIEW_SELECTION,
    })
  ).filter(
    (row) => (row.appName ?? '') === '' || row.appName === removal.appName,
  );
  const removedAt = Date.parse(sentAt);

  if (
    rows.some(
      (row) =>
        row.removedAt !== null && Date.parse(row.removedAt) === removedAt,
    )
  ) {
    return false;
  }

  const target = rows.find(
    (row) =>
      row.removedAt === null &&
      row.publishedAt !== null &&
      Date.parse(row.publishedAt) <= removedAt,
  );

  if (target === undefined) {
    return false;
  }

  await updateReview(client, target.id, {
    removedAt: new Date(removedAt).toISOString(),
  });

  return true;
};

// Stores the Shopify review emails among `messages` as appReview rows, one per
// externalId. Rereading the same messages writes nothing and notifies nobody:
// the notice is keyed on the review, and an update never notices again.
export const syncAppReviews = async ({
  client,
  messages,
  now,
}: {
  client: ApiClient;
  messages: CrispMessageRow[];
  now: Date;
}): Promise<AppReviewSyncSummary> => {
  const emails = readReviewEmails(messages);
  const summary: AppReviewSyncSummary = {
    reviews: emails.length,
    created: 0,
    updated: 0,
    removed: 0,
    notified: 0,
  };

  const emailsByExternalId = new Map<string, ReviewEmail[]>();

  for (const email of emails) {
    const { externalId } = email.review;

    emailsByExternalId.set(externalId, [
      ...(emailsByExternalId.get(externalId) ?? []),
      email,
    ]);
  }

  const storedByExternalId = new Map(
    (await listStoredReviews(client, [...emailsByExternalId.keys()])).flatMap(
      (row) =>
        row.externalId === null ? [] : [[row.externalId, row] as const],
    ),
  );

  for (const [externalId, group] of emailsByExternalId) {
    const stored = storedByExternalId.get(externalId) ?? null;
    const adopted =
      stored === null ? await findReviewWithoutId(client, group[0]) : null;

    if (adopted !== null) {
      const adoption = planAppReviewWrite({ emails: group, existing: adopted });

      await updateReview(client, adopted.id, {
        ...(adoption.kind === 'update' ? adoption.data : {}),
        externalId,
        reviewUrl: group[0].review.reviewUrl,
      });
      summary.updated += 1;

      continue;
    }

    const plan = planAppReviewWrite({ emails: group, existing: stored });

    if (plan.kind === 'update') {
      await updateReview(client, plan.id, plan.data);
      summary.updated += 1;
    }

    if (plan.kind !== 'create') {
      continue;
    }

    // The notice is for the review as first published. It goes out before the
    // row exists: a failed create leaves no row, so the next run plans the
    // create again and the dedupe key stops a second notice.
    const { review, message } = plan.firstEmail;

    if (
      shouldNotifyLowReview({
        rating: review.rating,
        sentAt: message.sentAt,
        now,
      })
    ) {
      await notify(client, buildLowReviewNotification(review));
      summary.notified += 1;
    }

    const { row, isNew } = await createReview(client, externalId, plan.data);

    if (isNew) {
      summary.created += 1;

      continue;
    }

    // Lost the create race: the emails may still have something to add to the
    // winner's row.
    const followUp = planAppReviewWrite({ emails: group, existing: row });

    if (followUp.kind === 'update') {
      await updateReview(client, followUp.id, followUp.data);
      summary.updated += 1;
    }
  }

  for (const message of messages) {
    const removal = parseReviewRemovalEmail(message.text);

    if (
      removal !== null &&
      (await markReviewRemoved(
        client,
        removal,
        message.sentAt ?? message.createdAt,
      ))
    ) {
      summary.removed += 1;
    }
  }

  return summary;
};
