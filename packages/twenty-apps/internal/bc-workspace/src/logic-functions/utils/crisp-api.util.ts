import { randomInt } from 'node:crypto';

import { CUSTOMER_CONFIRM_PROMPT } from '../../constants/customer-confirm-prompt';
import { type ConfirmPickerContent } from '../../utils/customer-confirm.util';
import { type CrispPluginSettings } from './read-bc-settings.util';

const CRISP_API_BASE_URL = 'https://api.crisp.chat/v1';
// S+ Chat (Chatwoot) and its CRM bridge routes (chatwoot repo,
// initializers/zz_crm_bridge.rb); option values carry the picker id because
// customer-support rebuilds the Crisp picker content from them.
const SUPPORT_CHAT_BASE_URL = 'https://chat.insight-snap.app';
const PICKER_VALUE_SEPARATOR = '|';

const sendChatwootConfirmPicker = async ({
  apiToken,
  sessionId,
  content,
}: {
  apiToken: string;
  sessionId: string;
  content: ConfirmPickerContent;
}): Promise<boolean> => {
  // The proxy in front of S+ Chat drops header names with underscores.
  const headers = {
    'api-access-token': apiToken,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const lookup = await fetch(
    `${SUPPORT_CHAT_BASE_URL}/api/v1/bss/crm/lookup?session=${encodeURIComponent(sessionId)}`,
    { headers, signal: AbortSignal.timeout(15_000) },
  );

  if (lookup.status === 404) {
    return false;
  }

  if (!lookup.ok) {
    throw new Error(`S+ Chat lookup answered HTTP ${lookup.status}`);
  }

  const { account_id: accountId, display_id: displayId } =
    (await lookup.json()) as { account_id?: number; display_id?: number };
  const response = await fetch(
    `${SUPPORT_CHAT_BASE_URL}/api/v1/accounts/${accountId}/bss/crm/conversations/${displayId}/messages`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        content: content.text,
        fingerprint: String(Date.now() * 1000 + randomInt(1000)),
        sender_name: CUSTOMER_CONFIRM_PROMPT.nickname,
        items: content.choices.map((choice) => ({
          title: choice.label,
          value: `${content.id}${PICKER_VALUE_SEPARATOR}${choice.value}`,
        })),
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) {
    throw new Error(`S+ Chat send picker answered HTTP ${response.status}`);
  }

  return true;
};

export const sendCrispConfirmPicker = async ({
  crisp,
  websiteId,
  sessionId,
  content,
}: {
  crisp: CrispPluginSettings;
  websiteId: string;
  sessionId: string;
  content: ConfirmPickerContent;
}): Promise<void> => {
  // A chat S+ Chat holds is answered there; the rest are still Crisp's.
  if (
    crisp.chatwootApiToken.length > 0 &&
    (await sendChatwootConfirmPicker({
      apiToken: crisp.chatwootApiToken,
      sessionId,
      content,
    }))
  ) {
    return;
  }

  const authorization = `Basic ${Buffer.from(`${crisp.identifier}:${crisp.key}`).toString('base64')}`;
  const response = await fetch(
    `${CRISP_API_BASE_URL}/website/${encodeURIComponent(websiteId)}/conversation/${encodeURIComponent(sessionId)}/message`,
    {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'X-Crisp-Tier': 'plugin',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        type: 'picker',
        from: 'operator',
        origin: 'chat',
        content,
        fingerprint: Date.now() * 1000 + randomInt(1000),
        user: { type: 'website', nickname: CUSTOMER_CONFIRM_PROMPT.nickname },
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) {
    const envelope = (await response.json().catch(() => ({}))) as { reason?: unknown };

    throw new Error(
      `Crisp send picker answered HTTP ${response.status}: ${typeof envelope.reason === 'string' ? envelope.reason : response.statusText}`,
    );
  }
};
