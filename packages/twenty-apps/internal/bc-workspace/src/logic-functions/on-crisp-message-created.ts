import {
  defineLogicFunction,
  type ObjectRecordCreateEvent,
} from 'twenty-sdk/define';
import {
  type DatabaseEventPayload,
  enqueueJobs,
} from 'twenty-sdk/logic-function';

import {
  CLASSIFY_MESSAGE_JOB_LOGIC_FUNCTION_UID,
  ON_CRISP_MESSAGE_CREATED_LOGIC_FUNCTION_UID,
} from '../constants/universal-identifiers';
import {
  type CrispMessageNode,
  handleCrispMessage,
  readCrispMessage,
} from './utils/automation-crisp.util';
import { handleShopifyReviewMessage } from './utils/automation-shopify-review.util';
import { createAppClient } from './utils/create-app-client.util';
import { looksLikeShopifyReviewEmail } from '../utils/shopify-review-email.util';
import { isGeminiConfigured, readBcSettings } from './utils/read-bc-settings.util';

const isAiIssueDetectionReady = (): boolean => {
  const settings = readBcSettings();

  return settings.isAiIssueDetectionEnabled && isGeminiConfigured(settings.gemini);
};

const handler = async (
  event: DatabaseEventPayload<ObjectRecordCreateEvent<CrispMessageNode>>,
) => {
  const client = createAppClient();
  const message = await readCrispMessage(client, event.recordId);

  if (message === null) {
    return { outcome: 'ignored', reason: 'message not found' };
  }

  if (looksLikeShopifyReviewEmail(message.text)) {
    return handleShopifyReviewMessage(client, message);
  }

  const result = await handleCrispMessage(client, message);

  if (
    result.outcome === 'client-message' &&
    result.shouldClassify &&
    isAiIssueDetectionReady()
  ) {
    // Queued: the model call is slow and its failure must not replay the
    // timeline write above.
    await enqueueJobs({
      logicFunctionUniversalIdentifier: CLASSIFY_MESSAGE_JOB_LOGIC_FUNCTION_UID,
      payloads: [{ messageId: message.id, vipClientId: result.vipClientId }],
      retryLimit: 2,
    });
  }

  return result;
};

export default defineLogicFunction({
  universalIdentifier: ON_CRISP_MESSAGE_CREATED_LOGIC_FUNCTION_UID,
  name: 'on-crisp-message-created',
  description:
    'Logs VIP client Crisp messages on the timeline, tracks BC replies awaiting an answer, queues AI issue detection and records Shopify review emails of VIP clients.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: {
    eventName: 'crispMessage.created',
  },
  handler,
});
