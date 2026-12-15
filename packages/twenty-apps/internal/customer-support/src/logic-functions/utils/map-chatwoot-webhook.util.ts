import { createHmac, timingSafeEqual } from 'node:crypto';

import {
  buildChatwootSessionData,
  buildChatwootSessionId,
  type ChatwootConversation,
  type ChatwootMessage,
  toCrispMessages,
  toCrispState,
} from './chatwoot-api.util';
import {
  type CrispSettings,
  type CrispWebsite,
  findChatwootWebsite,
} from './read-crisp-settings.util';

export type ChatwootWebhookBody = ChatwootMessage & {
  event?: string;
  account?: { id?: number };
  inbox?: { id?: number };
  conversation?: ChatwootConversation;
} & ChatwootConversation;

export type MappedChatwootEvent = {
  website: CrispWebsite;
  event: string;
  data: Record<string, unknown>;
};

// Chatwoot signs "<timestamp>.<raw body>" (X-Chatwoot-Timestamp,
// X-Chatwoot-Signature: sha256=<hex>).
export const verifyChatwootSignature = ({
  secret,
  timestamp,
  signature,
  rawBody,
}: {
  secret: string;
  timestamp: string | undefined;
  signature: string | undefined;
  rawBody: string | undefined;
}): boolean => {
  if (
    secret.length === 0 ||
    typeof timestamp !== 'string' ||
    timestamp.length === 0 ||
    typeof signature !== 'string' ||
    typeof rawBody !== 'string'
  ) {
    return false;
  }

  const expected = Buffer.from(
    `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`,
    'utf8',
  );
  const received = Buffer.from(signature.trim().toLowerCase(), 'utf8');

  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
};

// A Chatwoot delivery as the Crisp web hook event the CRM already handles.
// Message events carry their conversation; conversation events are the
// conversation itself.
export const mapChatwootWebhook = (
  settings: CrispSettings,
  body: ChatwootWebhookBody,
): MappedChatwootEvent | undefined => {
  const isMessageEvent =
    body.event === 'message_created' || body.event === 'message_updated';
  const conversation = isMessageEvent ? body.conversation : body;
  const accountId = body.account?.id;

  if (conversation === undefined || accountId === undefined) {
    return undefined;
  }

  const website = findChatwootWebsite(
    settings,
    accountId,
    conversation.inbox_id ?? body.inbox?.id,
  );

  if (website === undefined || conversation.id === undefined) {
    return undefined;
  }

  const sessionId = buildChatwootSessionId(accountId, conversation);

  switch (body.event) {
    case 'message_created': {
      const [message] = toCrispMessages(body, sessionId, website.websiteId);

      if (message === undefined) {
        return undefined;
      }

      return {
        website,
        event:
          message.from === 'operator' ? 'message:received' : 'message:send',
        data: { ...message },
      };
    }
    case 'message_updated': {
      const [message] = toCrispMessages(body, sessionId, website.websiteId);

      if (message === undefined) {
        return undefined;
      }

      return {
        website,
        event: 'message:updated',
        data: {
          session_id: sessionId,
          fingerprint: message.fingerprint,
          type: message.type,
          content: message.content,
        },
      };
    }
    case 'conversation_created':
      return {
        website,
        event: 'session:request:initiated',
        data: { session_id: sessionId },
      };
    case 'conversation_status_changed': {
      const state = toCrispState(conversation.status);

      return state === undefined
        ? undefined
        : {
            website,
            event: 'session:set_state',
            data: { session_id: sessionId, state },
          };
    }
    case 'conversation_updated':
      return {
        website,
        event: 'session:set_data',
        data: {
          session_id: sessionId,
          data: buildChatwootSessionData(conversation),
        },
      };
    default:
      return undefined;
  }
};
