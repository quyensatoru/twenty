import { randomInt } from 'node:crypto';

import { CUSTOMER_CONFIRM_PROMPT } from '../../constants/customer-confirm-prompt';
import { type ConfirmPickerContent } from '../../utils/customer-confirm.util';
import { type CrispPluginSettings } from './read-bc-settings.util';

const CRISP_API_BASE_URL = 'https://api.crisp.chat/v1';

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
