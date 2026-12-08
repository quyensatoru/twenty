import { type ApiClient } from '../../types/api-client';
import { type VipClientRecord } from '../../types/bc-records';
import { type ReviewImportResult } from '../../types/settings';
import { buildReviewEmailFilter } from '../../utils/review-email-filter.util';
import { parseShopifyReviewEmail } from '../../utils/shopify-review-email.util';
import { ingestShopifyReview } from './automation-shopify-review.util';
import { listAllRecords } from './list-all-records.util';

// Older low reviews are history; only recent ones still need a BC to act.
const TASK_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export const importShopifyReviewEmails = async ({
  client,
  vipClients,
  shopDomain,
}: {
  client: ApiClient;
  vipClients: VipClientRecord[];
  shopDomain?: string;
}): Promise<ReviewImportResult> => {
  const messages = await listAllRecords<{
    id: string;
    text: string | null;
    sentAt: string | null;
  }>({
    client,
    pluralName: 'crispMessages',
    filter: buildReviewEmailFilter(shopDomain),
    selection: { id: true, text: true, sentAt: true },
    // Oldest first, so an edited review finds the one it replaces.
    orderBy: [{ sentAt: 'AscNullsFirst' }],
    maxRecords: 5_000,
  });
  const vipClientByDomain = new Map(
    vipClients.flatMap((vipClient) =>
      vipClient.shopDomain === null
        ? []
        : [[vipClient.shopDomain.toLowerCase(), vipClient] as const],
    ),
  );
  const result: ReviewImportResult = { scanned: messages.length, vipReviews: 0, created: 0 };
  const now = Date.now();

  for (const message of messages) {
    const review = parseShopifyReviewEmail(message.text);
    const vipClient = review === null ? undefined : vipClientByDomain.get(review.shopDomain);

    if (review === null || vipClient === undefined) {
      continue;
    }

    const receivedAt = message.sentAt ?? new Date(now).toISOString();
    const outcome = await ingestShopifyReview({
      client,
      review,
      receivedAt,
      vipClient,
      shouldCreateTask: now - Date.parse(receivedAt) <= TASK_WINDOW_MS,
    });

    if (outcome.outcome === 'review') {
      result.vipReviews += 1;
      result.created += outcome.isNew ? 1 : 0;
    }
  }

  return result;
};
