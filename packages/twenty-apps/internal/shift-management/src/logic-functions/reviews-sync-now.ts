import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { REVIEWS_RESYNC_LOOKBACK_DAYS } from '../constants/query-limits';
import { CS_SHIFT_REVIEWS_SYNC_NOW_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REVIEWS_SYNC_NOW_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listReviewEmailMessages } from './utils/list-review-email-messages.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { syncAppReviews } from './utils/sync-app-reviews.util';

const MILLISECONDS_PER_DAY = 86_400_000;

// "Đồng bộ ngay": reads the review emails of the last 30 days again, without
// touching the Crisp sync cursor. Rows already stored are left as they are.
const handler = async (
  _event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const now = new Date();
    const from = new Date(
      now.getTime() - REVIEWS_RESYNC_LOOKBACK_DAYS * MILLISECONDS_PER_DAY,
    ).toISOString();
    const client = createAppClient();
    const messages = await listReviewEmailMessages(from);

    return {
      success: true,
      from,
      messages: messages.length,
      ...(await syncAppReviews({ client, messages, now })),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REVIEWS_SYNC_NOW_LOGIC_FUNCTION_UID,
  name: 'cs-shift-reviews-sync-now',
  description:
    'Route: a manager re-reads the Shopify review emails of the last 30 days from Crisp.',
  timeoutSeconds: 120,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REVIEWS_SYNC_NOW_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
