import {
  MATTERMOST_BASE_URL_VARIABLE,
  MATTERMOST_BOT_TOKEN_VARIABLE,
  MATTERMOST_CTV_CHANNEL_ID_VARIABLE,
} from '../../constants/application-variable-names';
import { readApplicationVariable } from './read-application-variable.util';

export type MattermostResult = { ok: true } | { ok: false; error: string };

type MattermostCall<TBody> =
  | { ok: true; body: TBody }
  | { ok: false; error: string };

const RETRY_DELAY_MS = 500;
const REQUEST_TIMEOUT_MS = 8000;
const ERROR_BODY_MAX_LENGTH = 300;

export const isMattermostConfigured = (): boolean =>
  readApplicationVariable(MATTERMOST_BASE_URL_VARIABLE).length > 0 &&
  readApplicationVariable(MATTERMOST_BOT_TOKEN_VARIABLE).length > 0;

export const readCtvChannelId = (): string =>
  readApplicationVariable(MATTERMOST_CTV_CHANNEL_ID_VARIABLE);

// 4xx other than 429 is a rejection that repeating cannot fix.
const isRetryableStatus = (status: number): boolean =>
  status === 429 || status >= 500;

// A server error page or a proxy can echo the Authorization header back, and the
// error text ends up on a notification row members can reach.
const redactToken = (text: string): string => {
  const token = readApplicationVariable(MATTERMOST_BOT_TOKEN_VARIABLE);

  return token.length === 0 ? text : text.split(token).join('[redacted]');
};

const sleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

// A second network error throws; `call` turns it into a result.
const requestWithRetry = async (
  path: string,
  init: RequestInit,
): Promise<Response> => {
  const baseUrl = readApplicationVariable(MATTERMOST_BASE_URL_VARIABLE).replace(
    /\/+$/,
    '',
  );
  const token = readApplicationVariable(MATTERMOST_BOT_TOKEN_VARIABLE);
  const send = () =>
    fetch(`${baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
    });

  try {
    const response = await send();

    if (!isRetryableStatus(response.status)) {
      return response;
    }
  } catch {
    // Retried once below.
  }

  await sleep(RETRY_DELAY_MS);

  return send();
};

const call = async <TBody>(
  path: string,
  init: RequestInit,
): Promise<MattermostCall<TBody>> => {
  try {
    const response = await requestWithRetry(path, init);

    if (!response.ok) {
      const text = redactToken(await response.text());

      return {
        ok: false,
        error: `Mattermost HTTP ${response.status}: ${text.slice(0, ERROR_BODY_MAX_LENGTH)}`,
      };
    }

    return { ok: true, body: (await response.json()) as TBody };
  } catch (error) {
    return {
      ok: false,
      error: redactToken(
        error instanceof Error ? error.message : String(error),
      ),
    };
  }
};

export const postToChannel = async (
  channelId: string,
  message: string,
): Promise<MattermostResult> => {
  // Generated once and sent on both attempts: a retry after the server already
  // stored the post is then recognised instead of posting twice.
  const posted = await call<{ id: string }>('/api/v4/posts', {
    method: 'POST',
    body: JSON.stringify({
      channel_id: channelId,
      message,
      pending_post_id: crypto.randomUUID(),
    }),
  });

  return posted.ok ? { ok: true } : posted;
};

export type MattermostBotUserResult =
  | { ok: true; botUserId: string }
  | { ok: false; error: string };

export const readBotUserId = async (): Promise<MattermostBotUserResult> => {
  const bot = await call<{ id: string }>('/api/v4/users/me', { method: 'GET' });

  return bot.ok ? { ok: true, botUserId: bot.body.id } : bot;
};

// A direct message needs the channel between the bot and the user. A caller
// sending several passes the bot's id so it is looked up once, not per message.
export const postDirectMessage = async (
  mattermostUserId: string,
  message: string,
  botUserId?: string,
): Promise<MattermostResult> => {
  let resolvedBotUserId = botUserId;

  if (resolvedBotUserId === undefined) {
    const bot = await readBotUserId();

    if (!bot.ok) {
      return bot;
    }

    resolvedBotUserId = bot.botUserId;
  }

  const channel = await call<{ id: string }>('/api/v4/channels/direct', {
    method: 'POST',
    body: JSON.stringify([resolvedBotUserId, mattermostUserId]),
  });

  if (!channel.ok) {
    return channel;
  }

  return postToChannel(channel.body.id, message);
};
