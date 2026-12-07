import { defineLogicFunction } from 'twenty-sdk/define';

import { REVIEW_IMPORT_ROUTE_PATH } from '../constants/route-paths';
import { REVIEW_IMPORT_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type VipClientRecord } from '../types/bc-records';
import { type ReviewImportResult } from '../types/settings';
import { parseShopifyReviewEmail } from '../utils/shopify-review-email.util';
import { ingestShopifyReview } from './utils/automation-shopify-review.util';
import { listAllRecords } from './utils/list-all-records.util';
import { VIP_CLIENT_SELECTION } from './utils/record-selections';
import { assertCanManageSettings } from './utils/resolve-bc-scope.util';
import { runBcRoute } from './utils/run-bc-route.util';

// Older low reviews are history; only recent ones still need a BC to act.
const TASK_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

const handler = async () =>
  runBcRoute(async ({ client, scope }) => {
    assertCanManageSettings(scope);

    const [messages, vipClients] = await Promise.all([
      listAllRecords<{ id: string; text: string | null; sentAt: string | null }>({
        client,
        pluralName: 'crispMessages',
        filter: {
          or: [
            { text: { ilike: '%] Review by %published%' } },
            { text: { ilike: '%] Review updated by %' } },
          ],
        },
        selection: { id: true, text: true, sentAt: true },
        // Oldest first, so an edited review finds the one it replaces.
        orderBy: [{ sentAt: 'AscNullsFirst' }],
        maxRecords: 5_000,
      }),
      listAllRecords<VipClientRecord>({
        client,
        pluralName: 'vipClients',
        selection: VIP_CLIENT_SELECTION,
      }),
    ]);
    const vipClientByDomain = new Map(
      vipClients.flatMap((vipClient) =>
        vipClient.shopDomain === null ? [] : [[vipClient.shopDomain.toLowerCase(), vipClient] as const],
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
  });

export default defineLogicFunction({
  universalIdentifier: REVIEW_IMPORT_LOGIC_FUNCTION_UID,
  name: 'bc-review-import',
  description:
    'Route: records the Shopify App Store review emails already in Crisp as reviews of the VIP clients they name.',
  timeoutSeconds: 300,
  httpRouteTriggerSettings: {
    path: REVIEW_IMPORT_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
