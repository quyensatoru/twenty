import { type ApiClient } from '../../types/api-client';
import { type BcReviewRecord, type VipClientRecord } from '../../types/bc-records';
import { buildLowReviewTaskTitle } from '../../utils/auto-task-title.util';
import {
  parseShopifyReviewEmail,
  type ShopifyReviewEmail,
} from '../../utils/shopify-review-email.util';
import { findReplacedReview, inferReviewAppName } from '../../utils/review-app-name.util';
import { buildLowReviewTaskKey } from '../../utils/trigger-keys.util';
import { recordActivity } from './activity-store.util';
import { upsertAutoTask } from './auto-task.util';
import { findVipClientByShopDomain } from './automation-records.util';
import { ingestReview } from './ingest-review.util';
import { listAllRecords } from './list-all-records.util';
import { listVipMerchants } from './plan-snapshot-store.util';
import { BC_REVIEW_SELECTION } from './record-selections';
import { findFirstRecord, updateRecord } from './record-store.util';

export const LOW_REVIEW_MAX_RATING = 2;

export type ShopifyReviewOutcome =
  | { outcome: 'ignored'; reason: string }
  | { outcome: 'review'; vipClientId: string; reviewId: string; isNew: boolean };

const findStoredReview = (
  client: ApiClient,
  externalId: string,
): Promise<BcReviewRecord | null> =>
  findFirstRecord<BcReviewRecord>({
    client,
    objectNamePlural: 'bcReviews',
    filter: { externalId: { eq: externalId } },
    selection: BC_REVIEW_SELECTION,
  });

// Shopify gives an edited review a new id and removes the old one, so the
// client's latest review of that app takes the new id instead of counting twice.
const adoptReplacedReview = async (
  client: ApiClient,
  vipClientId: string,
  review: ShopifyReviewEmail,
): Promise<BcReviewRecord | null> => {
  if ((await findStoredReview(client, review.reviewId)) !== null) {
    return null;
  }

  const previous = findReplacedReview(
    await listAllRecords<BcReviewRecord>({
      client,
      pluralName: 'bcReviews',
      filter: { vipClientId: { eq: vipClientId } },
      selection: BC_REVIEW_SELECTION,
      orderBy: [{ publishedAt: 'DescNullsLast' }],
    }),
    review.appName,
  );

  if (previous === null) {
    return null;
  }

  await updateRecord({
    client,
    objectNameSingular: 'bcReview',
    id: previous.id,
    data: { externalId: review.reviewId },
  });

  return previous;
};

// The shop's merchants may not be linked to the client yet.
const readAppNameFromMerchants = async (
  client: ApiClient,
  vipClient: VipClientRecord,
): Promise<string | null> =>
  inferReviewAppName(
    await listVipMerchants(client, {
      or: [
        { vipClientId: { eq: vipClient.id } },
        ...(vipClient.shopDomain === null
          ? []
          : [{ name: { ilike: vipClient.shopDomain.replace(/[\\%_]/g, '\\$&') } }]),
      ],
    }),
  );

export const ingestShopifyReview = async ({
  client,
  review: email,
  receivedAt,
  vipClient,
  shouldCreateTask,
}: {
  client: ApiClient;
  review: ShopifyReviewEmail;
  receivedAt: string;
  vipClient: VipClientRecord;
  shouldCreateTask: boolean;
}): Promise<ShopifyReviewOutcome> => {
  // An app already on the review, maybe corrected by hand, beats a guess.
  const knownAppName =
    email.appName ??
    (await findStoredReview(client, email.reviewId))?.appName ??
    (await readAppNameFromMerchants(client, vipClient));
  const replaced =
    email.kind === 'UPDATED'
      ? await adoptReplacedReview(client, vipClient.id, { ...email, appName: knownAppName })
      : null;
  const review = { ...email, appName: knownAppName ?? replaced?.appName ?? null };
  const result = await ingestReview({
    client,
    vipClient,
    isAppOptional: true,
    body: {
      reviewId: review.reviewId,
      appName: review.appName ?? undefined,
      rating: review.rating,
      publishedAt: receivedAt,
      reviewUrl: review.reviewUrl,
      reviewerName: review.reviewerName ?? undefined,
      body: review.body ?? undefined,
      isVerified: true,
    },
  });
  const reviewRecordId = String(result.reviewId);

  if (replaced !== null && replaced.rating !== review.rating) {
    await recordActivity(client, {
      vipClientId: vipClient.id,
      type: 'REVIEW',
      title: `Review${review.appName === null ? '' : ` for ${review.appName}`} changed from ${replaced.rating ?? '?'}★ to ${review.rating}★`,
      summary: review.body,
      direction: 'INBOUND',
      topic: 'REVIEW',
      occurredAt: receivedAt,
      appName: review.appName,
      externalId: `review-update:${review.reviewId}`,
      sourceUrl: review.reviewUrl,
      metadata: { reviewId: reviewRecordId },
    });
  }

  if (shouldCreateTask && review.rating <= LOW_REVIEW_MAX_RATING) {
    await upsertAutoTask(client, {
      triggerKey: buildLowReviewTaskKey(review.reviewId),
      triggerType: 'LOW_REVIEW',
      vipClientId: vipClient.id,
      ownerId: vipClient.picId,
      title: buildLowReviewTaskTitle({ appName: review.appName, rating: review.rating }),
      notes: [review.body, review.reviewUrl].filter((part) => part !== null).join('\n\n'),
      category: 'RETENTION',
      priority: 'HIGH',
      appName: review.appName,
    });
  }

  return {
    outcome: 'review',
    vipClientId: vipClient.id,
    reviewId: reviewRecordId,
    isNew: result.isNew === true,
  };
};

// Shopify App Store review emails reach the support inbox in Crisp; they are
// the only review feed there is.
export const handleShopifyReviewMessage = async (
  client: ApiClient,
  message: { text: string | null; sentAt: string | null },
): Promise<ShopifyReviewOutcome> => {
  const review = parseShopifyReviewEmail(message.text);

  if (review === null) {
    return { outcome: 'ignored', reason: 'not a Shopify review email' };
  }

  const vipClient = await findVipClientByShopDomain(client, review.shopDomain);

  if (vipClient === null) {
    return { outcome: 'ignored', reason: 'not a VIP client' };
  }

  return ingestShopifyReview({
    client,
    review,
    receivedAt: message.sentAt ?? new Date().toISOString(),
    vipClient,
    shouldCreateTask: true,
  });
};
