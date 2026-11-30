import { kv } from 'twenty-sdk/logic-function';

import { type ApiClient } from '../../types/api-client';
import { type BcIssueRecord } from '../../types/bc-records';
import {
  buildConfirmPickerContent,
  decidePromptEligibility,
  type PromptSkipReason,
} from '../../utils/customer-confirm.util';
import {
  type CrispConversationNode,
  type CrispMessageNode,
} from './automation-crisp.util';
import { sendCrispConfirmPicker } from './crisp-api.util';
import { markIssueConfirmationAsked } from './issue-lifecycle.util';
import { isCrispPluginConfigured, readBcSettings } from './read-bc-settings.util';
import { findFirstRecord } from './record-store.util';

const buildCooldownKey = (conversationId: string): string =>
  `bc-confirm-cooldown:${conversationId}`;

export type ConfirmPromptOutcome =
  | { outcome: 'sent' }
  | { outcome: 'skipped'; reason: PromptSkipReason | 'no-crisp-session' }
  | { outcome: 'failed'; reason: string };

// Best effort: the issue and its task already exist, so a failed send is
// logged and never retried (a retry could put a second prompt in the chat).
export const askClientToConfirm = async ({
  client,
  issue,
  message,
  conversation,
}: {
  client: ApiClient;
  issue: BcIssueRecord;
  message: CrispMessageNode;
  conversation: CrispConversationNode | null;
}): Promise<ConfirmPromptOutcome> => {
  const { crisp, customerConfirm } = readBcSettings();

  if (
    conversation === null ||
    conversation.websiteId === null ||
    conversation.sessionId === null
  ) {
    return { outcome: 'skipped', reason: 'no-crisp-session' };
  }

  const cooldownKey = buildCooldownKey(conversation.id);
  const [laterOperatorMessage, lastPromptAt] = await Promise.all([
    message.sentAt === null
      ? Promise.resolve(null)
      : findFirstRecord<{ id: string }>({
          client,
          objectNamePlural: 'crispMessages',
          filter: {
            conversationId: { eq: conversation.id },
            sender: { eq: 'OPERATOR' },
            sentAt: { gt: message.sentAt },
          },
          selection: { id: true },
        }),
    kv.get<string>(cooldownKey),
  ]);
  const eligibility = decidePromptEligibility({
    isEnabled: customerConfirm.isEnabled,
    isCrispConfigured: isCrispPluginConfigured(crisp),
    alreadyAsked: issue.customerConfirmation !== null,
    messageSentAt: message.sentAt,
    maxAgeMinutes: customerConfirm.maxAgeMinutes,
    hasLaterOperatorMessage: laterOperatorMessage !== null,
    lastPromptAt,
    cooldownHours: customerConfirm.cooldownHours,
  });

  if (!eligibility.shouldSend) {
    return { outcome: 'skipped', reason: eligibility.reason };
  }

  try {
    await sendCrispConfirmPicker({
      crisp,
      websiteId: conversation.websiteId,
      sessionId: conversation.sessionId,
      content: buildConfirmPickerContent(issue.id),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);

    console.warn(`BC confirmation prompt for issue ${issue.id} not sent: ${reason}`);

    return { outcome: 'failed', reason };
  }

  const now = new Date().toISOString();

  await kv.set(cooldownKey, now);
  await markIssueConfirmationAsked(client, issue, now);

  return { outcome: 'sent' };
};
