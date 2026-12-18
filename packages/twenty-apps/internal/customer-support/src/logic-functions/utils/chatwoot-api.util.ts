import { SUPPORT_CHAT_BASE_URL } from '../../constants/crisp';
import {
  type CrispConversationPayload,
  type CrispMessagePayload,
} from '../../types/crisp-api';
import {
  type ChatwootWebsite,
  type CrispSettings,
  type CrispWebsite,
} from './read-crisp-settings.util';

// S+ Chat (Chatwoot) behind the Crisp calls of crisp-api.util: answers come
// back in Crisp's shapes so the sync, web hook, plan data and reply code stay
// as they are. Session ids: an imported chat keeps its Crisp session id (the
// importer stores it as conversation identifier "crisp:<id>"), a new chat is
// "cw_<account>_<display id>". Message fingerprints: the Crisp one for
// imported messages, the CRM's own for messages the CRM sent, else cw<id>.
// The /api/v1/bss/crm routes are S+ Chat additions (chatwoot repo,
// initializers/zz_crm_bridge.rb).

const CHATWOOT_SESSION_PATTERN = /^cw_(\d+)_(\d+)$/;
const MESSAGE_PAGE_SIZE = 100;
const MAX_MESSAGE_PAGES = 50;
const REQUEST_TIMEOUT_MS = 30_000;
// The CRM sends this many conversations per page to Crisp callers; Chatwoot
// pages by 25, so one CRM page reads several Chatwoot pages.
const CHATWOOT_LIST_PAGE_SIZE = 25;
const CHATWOOT_PAGES_PER_CRM_PAGE = 2;
const CRISP_DATA_PREFIX = 'crisp_';
// Bot prompts the support-chat module shows in the widget: Crisp never stored
// them (message.show is local), so they stay out of the CRM too.
const MODULE_BOT_MARKER = 'bot';

export class ChatwootApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type ChatwootSender = {
  id?: number;
  name?: string;
  available_name?: string;
  email?: string | null;
  phone_number?: string | null;
  identifier?: string | null;
  type?: string;
  custom_attributes?: Record<string, unknown>;
  additional_attributes?: Record<string, unknown>;
};

type ChatwootAttachment = {
  id?: number;
  file_type?: string;
  data_url?: string;
  extension?: string | null;
  file_size?: number;
};

export type ChatwootMessage = {
  id?: number;
  content?: string | null;
  // The REST API sends the enum value, web hooks its name.
  message_type?: number | string;
  content_type?: string;
  content_attributes?: Record<string, unknown> | null;
  created_at?: number | string;
  private?: boolean;
  source_id?: string | null;
  sender?: ChatwootSender | null;
  attachments?: ChatwootAttachment[];
};

export type ChatwootConversation = {
  id?: number;
  inbox_id?: number;
  status?: string;
  created_at?: number;
  timestamp?: number;
  last_activity_at?: number;
  waiting_since?: number | null;
  labels?: string[];
  custom_attributes?: Record<string, unknown>;
  additional_attributes?: Record<string, unknown>;
  meta?: { sender?: ChatwootSender };
  messages?: ChatwootMessage[];
};

export type ChatwootConversationRef = {
  accountId: number;
  displayId: number;
  contactId: number | null;
};

const MESSAGE_TYPES = ['incoming', 'outgoing', 'activity', 'template'];

const readMessageType = (message: ChatwootMessage): string =>
  typeof message.message_type === 'number'
    ? (MESSAGE_TYPES[message.message_type] ?? '')
    : (message.message_type ?? '');

const toMilliseconds = (value: unknown): number | undefined => {
  if (typeof value === 'number' && value > 0) {
    return value * 1000;
  }

  if (typeof value === 'string' && value.length > 0) {
    const parsed = Date.parse(value);

    return Number.isNaN(parsed) ? undefined : parsed;
  }

  return undefined;
};

const readString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : undefined;

export const buildChatwootSessionId = (
  accountId: number,
  conversation: ChatwootConversation,
): string =>
  readString(conversation.additional_attributes?.crisp_session_id) ??
  `cw_${accountId}_${conversation.id}`;

// Chatwoot status -> Crisp state ("snoozed" is still waiting on support).
const CRISP_STATE_BY_STATUS: Record<string, string> = {
  open: 'unresolved',
  snoozed: 'unresolved',
  pending: 'pending',
  resolved: 'resolved',
};

export const toCrispState = (status: unknown): string | undefined =>
  typeof status === 'string' ? CRISP_STATE_BY_STATUS[status] : undefined;

// Crisp session data: what the apps set on the contact (same keys as in
// Crisp), what the importer kept from Crisp under crisp_<key>, and the
// contact identifier, which is the shop domain the apps sign in with.
export const buildChatwootSessionData = (
  conversation: ChatwootConversation,
): Record<string, string | number | boolean> => {
  const sender = conversation.meta?.sender;
  const data: Record<string, string | number | boolean> = {};
  const put = (key: string, value: unknown) => {
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      data[key] = value;
    }
  };

  for (const [key, value] of Object.entries(sender?.custom_attributes ?? {})) {
    if (key.startsWith(CRISP_DATA_PREFIX)) {
      put(key.slice(CRISP_DATA_PREFIX.length), value);
    }
  }

  for (const [key, value] of Object.entries(sender?.custom_attributes ?? {})) {
    if (!key.startsWith(CRISP_DATA_PREFIX)) {
      put(key, value);
    }
  }

  for (const [key, value] of Object.entries(
    conversation.custom_attributes ?? {},
  )) {
    put(key, value);
  }

  const identifier = readString(sender?.identifier);

  if (identifier !== undefined && data.contact_identifier === undefined) {
    data.contact_identifier = identifier;
  }

  return data;
};

const readFingerprint = (message: ChatwootMessage): string => {
  const sourceId = readString(message.source_id) ?? '';
  const crm = /^crm:(.+)$/.exec(sourceId);

  if (crm !== null) {
    return crm[1];
  }

  const imported = /^crisp:[^:]+:(.+)$/.exec(sourceId);

  if (imported !== null) {
    return imported[1];
  }

  return `cw${message.id}`;
};

// The BC confirm picker is sent as an input_select whose option values carry
// the picker id ("<picker id>|<choice value>"), so the Crisp picker content the
// BC automation reads can be rebuilt from the message alone.
const PICKER_VALUE_SEPARATOR = '|';

export const encodePickerValue = (pickerId: string, value: string): string =>
  `${pickerId}${PICKER_VALUE_SEPARATOR}${value}`;

const buildPickerContent = (
  message: ChatwootMessage,
): Record<string, unknown> => {
  const attributes = message.content_attributes ?? {};
  const items = Array.isArray(attributes.items)
    ? (attributes.items as Record<string, unknown>[])
    : [];
  const submitted = Array.isArray(attributes.submitted_values)
    ? (attributes.submitted_values as Record<string, unknown>[])
    : [];
  const submittedValues = new Set(
    submitted.map((value) => String(value?.value ?? '')),
  );
  let pickerId = '';
  const choices = items.map((item) => {
    const raw = String(item?.value ?? '');
    const separator = raw.lastIndexOf(PICKER_VALUE_SEPARATOR);

    if (separator > 0 && pickerId.length === 0) {
      pickerId = raw.slice(0, separator);
    }

    return {
      value: separator > 0 ? raw.slice(separator + 1) : raw,
      label: String(item?.title ?? ''),
      selected: submittedValues.has(raw),
    };
  });

  return { id: pickerId, text: message.content ?? '', choices };
};

// One Chatwoot message as the Crisp messages it would have been: a text and
// its files were separate messages in Crisp. Activity rows and the module's
// own bot prompts were never Crisp messages.
export const toCrispMessages = (
  message: ChatwootMessage,
  sessionId: string,
  websiteId: string,
): CrispMessagePayload[] => {
  const messageType = readMessageType(message);

  if (
    messageType === 'activity' ||
    message.content_attributes?.bss_bridge === MODULE_BOT_MARKER
  ) {
    return [];
  }

  const fingerprint = readFingerprint(message);
  const timestamp = toMilliseconds(message.created_at);
  const isOperator = messageType !== 'incoming';
  const senderName =
    readString(message.sender?.available_name) ??
    readString(message.sender?.name);
  const base = {
    session_id: sessionId,
    website_id: websiteId,
    from: isOperator ? 'operator' : 'user',
    origin: 'chat',
    timestamp,
    automated: messageType === 'template',
    ...(senderName === undefined && message.sender?.id === undefined
      ? {}
      : {
          user: {
            nickname: senderName,
            user_id:
              message.sender?.id === undefined
                ? undefined
                : String(message.sender.id),
          },
        }),
  };
  const payloads: CrispMessagePayload[] = [];
  const text = message.content ?? '';

  if (message.private === true) {
    payloads.push({ ...base, type: 'note', content: text, fingerprint });
  } else if (message.content_type === 'input_select') {
    payloads.push({
      ...base,
      type: 'picker',
      content: buildPickerContent(message),
      fingerprint,
    });
  } else if (text.trim().length > 0) {
    payloads.push({ ...base, type: 'text', content: text, fingerprint });
  }

  (message.attachments ?? []).forEach((attachment, index) => {
    if (message.private === true || attachment.data_url === undefined) {
      return;
    }

    payloads.push({
      ...base,
      type: 'file',
      content: {
        name: attachment.data_url.split('/').pop() ?? 'File',
        url: attachment.data_url,
        type:
          attachment.file_type === 'image'
            ? 'image/*'
            : 'application/octet-stream',
      },
      fingerprint:
        payloads.length === 0 ? fingerprint : `${fingerprint}_a${index}`,
    });
  });

  return payloads;
};

export const toCrispConversation = (
  conversation: ChatwootConversation,
  website: CrispWebsite & { chatwoot: ChatwootWebsite },
): CrispConversationPayload => {
  const sessionId = buildChatwootSessionId(
    website.chatwoot.accountId,
    conversation,
  );
  const sender = conversation.meta?.sender;
  const previews = (conversation.messages ?? []).flatMap((message) =>
    toCrispMessages(message, sessionId, website.websiteId),
  );
  const lastMessage = previews[previews.length - 1];
  const country = readString(sender?.additional_attributes?.country);

  return {
    session_id: sessionId,
    website_id: website.websiteId,
    state: toCrispState(conversation.status),
    created_at: toMilliseconds(conversation.created_at),
    updated_at: toMilliseconds(
      conversation.last_activity_at ?? conversation.timestamp,
    ),
    waiting_since: toMilliseconds(conversation.waiting_since),
    ...(lastMessage === undefined
      ? {}
      : {
          preview_message: {
            type: lastMessage.type,
            from: lastMessage.from,
            excerpt:
              typeof lastMessage.content === 'string'
                ? lastMessage.content
                : undefined,
            fingerprint: lastMessage.fingerprint,
          },
        }),
    meta: {
      nickname: readString(sender?.name),
      email: readString(sender?.email ?? undefined),
      phone: readString(sender?.phone_number ?? undefined),
      segments: conversation.labels ?? [],
      data: buildChatwootSessionData(conversation),
      ...(country === undefined
        ? {}
        : { device: { geolocation: { country } } }),
    },
  };
};

const chatwootRequest = async <TData>(
  settings: CrispSettings,
  path: string,
  {
    method = 'GET',
    query = {},
    body,
    isMissingAllowed = true,
  }: {
    method?: 'GET' | 'POST' | 'PUT';
    query?: Record<string, string | number | undefined>;
    body?: unknown;
    isMissingAllowed?: boolean;
  } = {},
): Promise<TData | undefined> => {
  const url = new URL(`${SUPPORT_CHAT_BASE_URL}${path}`);

  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) {
      url.searchParams.set(name, String(value));
    }
  }

  const response = await fetch(url, {
    method,
    // The proxy in front of S+ Chat drops header names with underscores;
    // Rails reads the hyphenated name as the same api_access_token.
    headers: {
      'api-access-token': settings.chatwoot.apiToken,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (response.status === 404 && isMissingAllowed) {
    return undefined;
  }

  if (!response.ok) {
    throw new ChatwootApiError(
      `S+ Chat ${path.split('?')[0]} answered HTTP ${response.status}`,
      response.status,
    );
  }

  return (await response.json().catch(() => undefined)) as TData | undefined;
};

const accountPath = (website: { chatwoot: ChatwootWebsite }): string =>
  `/api/v1/accounts/${website.chatwoot.accountId}`;

// The conversation a session id names. Imported chats are looked up once per
// process; a session that is not in S+ Chat yields undefined.
const refCache = new Map<string, ChatwootConversationRef>();

export const resolveChatwootConversation = async (
  settings: CrispSettings,
  sessionId: string,
): Promise<ChatwootConversationRef | undefined> => {
  const own = CHATWOOT_SESSION_PATTERN.exec(sessionId);

  if (own !== null) {
    return {
      accountId: Number(own[1]),
      displayId: Number(own[2]),
      contactId: null,
    };
  }

  const cached = refCache.get(sessionId);

  if (cached !== undefined) {
    return cached;
  }

  const found = await chatwootRequest<{
    account_id?: number;
    display_id?: number;
    contact_id?: number;
  }>(settings, '/api/v1/bss/crm/lookup', { query: { session: sessionId } });

  if (found?.account_id === undefined || found.display_id === undefined) {
    return undefined;
  }

  const ref = {
    accountId: found.account_id,
    displayId: found.display_id,
    contactId: found.contact_id ?? null,
  };

  refCache.set(sessionId, ref);

  return ref;
};

const fetchConversation = async (
  settings: CrispSettings,
  ref: ChatwootConversationRef,
): Promise<ChatwootConversation | undefined> =>
  chatwootRequest<ChatwootConversation>(
    settings,
    `/api/v1/accounts/${ref.accountId}/conversations/${ref.displayId}`,
  );

export const getChatwootConversation = async (
  settings: CrispSettings,
  website: CrispWebsite & { chatwoot: ChatwootWebsite },
  sessionId: string,
): Promise<CrispConversationPayload | undefined> => {
  const ref = await resolveChatwootConversation(settings, sessionId);

  if (ref === undefined) {
    return undefined;
  }

  const conversation = await fetchConversation(settings, ref);

  return conversation === undefined
    ? undefined
    : toCrispConversation(conversation, website);
};

const isInWebsiteInbox = (
  website: { chatwoot: ChatwootWebsite },
  conversation: ChatwootConversation,
): boolean =>
  website.chatwoot.inboxIds.length === 0 ||
  (conversation.inbox_id !== undefined &&
    website.chatwoot.inboxIds.includes(conversation.inbox_id));

// Newest activity first, like the Crisp list; `updatedSince` stops at the
// first conversation older than it.
export const listChatwootConversations = async (
  settings: CrispSettings,
  website: CrispWebsite & { chatwoot: ChatwootWebsite },
  { pageNumber, updatedSince }: { pageNumber: number; updatedSince?: string },
): Promise<CrispConversationPayload[]> => {
  const sinceMs =
    updatedSince === undefined ? undefined : Date.parse(updatedSince);
  const conversations: ChatwootConversation[] = [];

  for (let offset = 0; offset < CHATWOOT_PAGES_PER_CRM_PAGE; offset += 1) {
    const page = (pageNumber - 1) * CHATWOOT_PAGES_PER_CRM_PAGE + offset + 1;
    const result = await chatwootRequest<{
      data?: { payload?: ChatwootConversation[] };
    }>(settings, `${accountPath(website)}/conversations`, {
      query: { status: 'all', sort_by: 'last_activity_at_desc', page },
    });
    const batch = result?.data?.payload ?? [];
    const recent =
      sinceMs === undefined
        ? batch
        : batch.filter(
            (conversation) =>
              (toMilliseconds(conversation.last_activity_at) ?? 0) >= sinceMs,
          );

    conversations.push(...recent);

    if (
      batch.length < CHATWOOT_LIST_PAGE_SIZE ||
      recent.length < batch.length
    ) {
      break;
    }
  }

  return conversations
    .filter((conversation) => isInWebsiteInbox(website, conversation))
    .map((conversation) => toCrispConversation(conversation, website));
};

// The shop's chats, found through its contact (identifier = shop domain);
// all of them come back on the first page.
export const searchChatwootConversations = async (
  settings: CrispSettings,
  website: CrispWebsite & { chatwoot: ChatwootWebsite },
  { pageNumber, text }: { pageNumber: number; text: string },
): Promise<CrispConversationPayload[]> => {
  if (pageNumber > 1) {
    return [];
  }

  const contacts =
    (
      await chatwootRequest<{ payload?: { id?: number }[] }>(
        settings,
        `${accountPath(website)}/contacts/search`,
        { query: { q: text } },
      )
    )?.payload ?? [];
  const conversations: CrispConversationPayload[] = [];

  for (const contact of contacts) {
    if (contact.id === undefined) {
      continue;
    }

    const result = await chatwootRequest<{
      payload?: ChatwootConversation[];
    }>(
      settings,
      `${accountPath(website)}/contacts/${contact.id}/conversations`,
    );

    conversations.push(
      ...(result?.payload ?? [])
        .filter((conversation) => isInWebsiteInbox(website, conversation))
        .map((conversation) => toCrispConversation(conversation, website)),
    );
  }

  return conversations;
};

// Crisp hands out the thread newest batch first and the import walks back with
// `timestampBefore`; Chatwoot pages forward by message id, so the whole thread
// is read once and the part before the timestamp returned.
export const listChatwootMessages = async (
  settings: CrispSettings,
  website: CrispWebsite & { chatwoot: ChatwootWebsite },
  sessionId: string,
  timestampBefore?: number,
): Promise<CrispMessagePayload[]> => {
  if (timestampBefore !== undefined) {
    return [];
  }

  const ref = await resolveChatwootConversation(settings, sessionId);

  if (ref === undefined) {
    return [];
  }

  const payloads: CrispMessagePayload[] = [];
  let after = 0;

  for (let page = 0; page < MAX_MESSAGE_PAGES; page += 1) {
    const result = await chatwootRequest<{ payload?: ChatwootMessage[] }>(
      settings,
      `/api/v1/accounts/${ref.accountId}/conversations/${ref.displayId}/messages`,
      { query: { after } },
    );
    const batch = result?.payload ?? [];

    for (const message of batch) {
      payloads.push(...toCrispMessages(message, sessionId, website.websiteId));
    }

    const lastId = batch[batch.length - 1]?.id;

    if (batch.length < MESSAGE_PAGE_SIZE || lastId === undefined) {
      break;
    }

    after = lastId;
  }

  return payloads;
};

// Crisp kept app data per session; S+ Chat keeps it on the contact (where the
// apps write it). Only keys whose value changes are sent, so the crisp_*
// copies the importer kept are not duplicated under their plain names.
export const updateChatwootConversationData = async (
  settings: CrispSettings,
  website: CrispWebsite & { chatwoot: ChatwootWebsite },
  sessionId: string,
  data: Record<string, unknown>,
): Promise<void> => {
  const ref = await resolveChatwootConversation(settings, sessionId);
  const conversation =
    ref === undefined ? undefined : await fetchConversation(settings, ref);
  const contactId = conversation?.meta?.sender?.id;

  if (
    ref === undefined ||
    conversation === undefined ||
    contactId === undefined
  ) {
    throw new ChatwootApiError(
      `S+ Chat has no contact for session ${sessionId}`,
      404,
    );
  }

  const current = buildChatwootSessionData(conversation);
  const changed = Object.fromEntries(
    Object.entries(data).filter(([key, value]) => current[key] !== value),
  );

  if (Object.keys(changed).length === 0) {
    return;
  }

  await chatwootRequest(
    settings,
    `/api/v1/accounts/${ref.accountId}/contacts/${contactId}`,
    {
      method: 'PUT',
      isMissingAllowed: false,
      body: {
        custom_attributes: {
          ...(conversation.meta?.sender?.custom_attributes ?? {}),
          ...changed,
        },
      },
    },
  );
};

export type ChatwootOperatorMessage = {
  type: 'text' | 'file' | 'picker';
  content: unknown;
  fingerprint: number | string;
  nickname: string | null;
};

// Posted through the S+ Chat bridge so the message shows the CRM user's name
// (as the Crisp nickname did) and carries the CRM fingerprint back in its web
// hook echo.
export const sendChatwootOperatorMessage = async (
  settings: CrispSettings,
  sessionId: string,
  { type, content, fingerprint, nickname }: ChatwootOperatorMessage,
): Promise<void> => {
  const ref = await resolveChatwootConversation(settings, sessionId);

  if (ref === undefined) {
    throw new ChatwootApiError(
      `S+ Chat has no conversation for session ${sessionId}`,
      404,
    );
  }

  const record =
    typeof content === 'object' && content !== null
      ? (content as Record<string, unknown>)
      : {};
  let body: Record<string, unknown>;

  switch (type) {
    case 'file':
      body = {
        content: '',
        file_url: record.url,
        file_name: record.name,
        file_type: record.type,
      };
      break;
    case 'picker': {
      const pickerId = String(record.id ?? '');
      const choices = Array.isArray(record.choices)
        ? (record.choices as Record<string, unknown>[])
        : [];

      body = {
        content: String(record.text ?? ''),
        items: choices.map((choice) => ({
          title: String(choice.label ?? ''),
          value: encodePickerValue(pickerId, String(choice.value ?? '')),
        })),
      };
      break;
    }
    default:
      body = { content: typeof content === 'string' ? content : '' };
  }

  await chatwootRequest(
    settings,
    `/api/v1/accounts/${ref.accountId}/bss/crm/conversations/${ref.displayId}/messages`,
    {
      method: 'POST',
      isMissingAllowed: false,
      body: {
        ...body,
        fingerprint: String(fingerprint),
        ...(nickname === null ? {} : { sender_name: nickname }),
      },
    },
  );
};
