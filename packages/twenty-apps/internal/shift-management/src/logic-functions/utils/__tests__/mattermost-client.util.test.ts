import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isMattermostConfigured,
  postDirectMessage,
  postToChannel,
  readBotUserId,
} from '../mattermost-client.util';

const fetchMock = vi.fn();

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

const callUrls = (): string[] =>
  fetchMock.mock.calls.map(([url]) => url as string);

const settle = async <TResult>(promise: Promise<TResult>): Promise<TResult> => {
  await vi.runAllTimersAsync();

  return promise;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('MATTERMOST_BASE_URL', 'https://chat.example.com/');
  vi.stubEnv('MATTERMOST_BOT_TOKEN', 'bot-token');
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('isMattermostConfigured', () => {
  it('is true with a base URL and a token', () => {
    expect(isMattermostConfigured()).toBe(true);
  });

  it.each(['MATTERMOST_BASE_URL', 'MATTERMOST_BOT_TOKEN'])(
    'is false when %s is blank',
    (name) => {
      vi.stubEnv(name, '  ');

      expect(isMattermostConfigured()).toBe(false);
    },
  );
});

describe('postToChannel', () => {
  it('posts the message to the channel with the bot token', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];

    expect(url).toBe('https://chat.example.com/api/v4/posts');
    expect(init.method).toBe('POST');
    expect(init.headers.authorization).toBe('Bearer bot-token');
    expect(JSON.parse(init.body)).toEqual({
      channel_id: 'channel-1',
      message: 'hello',
      pending_post_id: expect.any(String),
    });
  });

  it('does not retry a rejection that repeating cannot fix', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('bad channel', { status: 403 }),
    );

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(result).toEqual({
      ok: false,
      error: 'Mattermost HTTP 403: bad channel',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once after a server error', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('down', { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries once after a rate limit', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('slow down', { status: 429 }))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    expect(await settle(postToChannel('channel-1', 'hello'))).toEqual({
      ok: true,
    });
  });

  it('gives up after the one retry and reports the last status', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('down', { status: 502 }))
      .mockResolvedValueOnce(new Response('still down', { status: 502 }));

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(result).toEqual({
      ok: false,
      error: 'Mattermost HTTP 502: still down',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries once after a network error', async () => {
    fetchMock
      .mockRejectedValueOnce(new Error('socket hang up'))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    expect(await settle(postToChannel('channel-1', 'hello'))).toEqual({
      ok: true,
    });
  });

  it('returns the error instead of throwing when the network stays down', async () => {
    fetchMock.mockRejectedValue(new Error('socket hang up'));

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(result).toEqual({ ok: false, error: 'socket hang up' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('truncates a long error body', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('x'.repeat(2000), { status: 400 }),
    );

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error.length).toBeLessThan(400);
  });
});

describe('postToChannel retry safety', () => {
  const readPendingPostId = (callIndex: number): string =>
    JSON.parse(fetchMock.mock.calls[callIndex][1].body).pending_post_id;

  it('sends the same pending_post_id on both attempts so a stored post is not doubled', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('gateway timeout', { status: 504 }))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    await settle(postToChannel('channel-1', 'hello'));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(readPendingPostId(0)).toEqual(expect.any(String));
    expect(readPendingPostId(0).length).toBeGreaterThan(0);
    expect(readPendingPostId(1)).toBe(readPendingPostId(0));
  });

  it('reuses it after a network error too', async () => {
    fetchMock
      .mockRejectedValueOnce(new Error('socket hang up'))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    await settle(postToChannel('channel-1', 'hello'));

    expect(readPendingPostId(0)).toEqual(expect.any(String));
    expect(readPendingPostId(1)).toBe(readPendingPostId(0));
  });

  it('uses a new pending_post_id for each separate post', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 'post-1' }));

    await settle(postToChannel('channel-1', 'first'));
    await settle(postToChannel('channel-1', 'second'));

    expect(readPendingPostId(1)).not.toBe(readPendingPostId(0));
  });
});

describe('request timeout', () => {
  it('gives every attempt its own 8 second abort signal', async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');

    fetchMock
      .mockResolvedValueOnce(new Response('down', { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    await settle(postToChannel('channel-1', 'hello'));

    expect(timeoutSpy).toHaveBeenCalledTimes(2);
    expect(timeoutSpy).toHaveBeenCalledWith(8000);

    const [firstSignal, secondSignal] = fetchMock.mock.calls.map(
      ([, init]) => init.signal,
    );

    expect(firstSignal).toBeInstanceOf(AbortSignal);
    expect(secondSignal).toBeInstanceOf(AbortSignal);
    expect(secondSignal).not.toBe(firstSignal);

    timeoutSpy.mockRestore();
  });

  it('treats an aborted attempt as a network error and retries it', async () => {
    fetchMock
      .mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    expect(await settle(postToChannel('channel-1', 'hello'))).toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('bot token', () => {
  it('never appears in the error when the server echoes it back', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('Invalid or expired session, token=bot-token', {
        status: 401,
      }),
    );

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain('bot-token');
  });

  it('is cut out even when it sits across the length cut-off', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(`${'x'.repeat(295)}bot-token${'y'.repeat(50)}`, {
        status: 400,
      }),
    );

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(JSON.stringify(result)).not.toContain('bot-');
  });

  it('never appears in the error of a failed network call', async () => {
    fetchMock.mockRejectedValue(new Error('request to bot-token@host failed'));

    const result = await settle(postToChannel('channel-1', 'hello'));

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain('bot-token');
  });
});

describe('readBotUserId', () => {
  it("returns the bot's own user id", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'bot-user' }));

    expect(await settle(readBotUserId())).toEqual({
      ok: true,
      botUserId: 'bot-user',
    });
    expect(callUrls()).toEqual(['https://chat.example.com/api/v4/users/me']);
  });

  it('returns the failure instead of throwing', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('unauthorized', { status: 401 }),
    );

    expect(await settle(readBotUserId())).toEqual({
      ok: false,
      error: 'Mattermost HTTP 401: unauthorized',
    });
  });
});

describe('postDirectMessage', () => {
  it('opens a direct channel between the bot and the user, then posts to it', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: 'bot-user' }))
      .mockResolvedValueOnce(jsonResponse({ id: 'direct-channel' }))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    const result = await settle(postDirectMessage('mattermost-user', 'hello'));

    expect(result).toEqual({ ok: true });
    expect(callUrls()).toEqual([
      'https://chat.example.com/api/v4/users/me',
      'https://chat.example.com/api/v4/channels/direct',
      'https://chat.example.com/api/v4/posts',
    ]);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual([
      'bot-user',
      'mattermost-user',
    ]);
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
      channel_id: 'direct-channel',
      message: 'hello',
      pending_post_id: expect.any(String),
    });
  });

  it('stops at the first failing step without posting', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('unauthorized', { status: 401 }),
    );

    const result = await settle(postDirectMessage('mattermost-user', 'hello'));

    expect(result).toEqual({
      ok: false,
      error: 'Mattermost HTTP 401: unauthorized',
    });
    expect(callUrls()).toEqual(['https://chat.example.com/api/v4/users/me']);
  });

  it('skips the lookup of the bot when the caller already has its id', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: 'direct-channel' }))
      .mockResolvedValueOnce(jsonResponse({ id: 'post-1' }));

    const result = await settle(
      postDirectMessage('mattermost-user', 'hello', 'bot-user'),
    );

    expect(result).toEqual({ ok: true });
    expect(callUrls()).toEqual([
      'https://chat.example.com/api/v4/channels/direct',
      'https://chat.example.com/api/v4/posts',
    ]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual([
      'bot-user',
      'mattermost-user',
    ]);
  });

  it('reports a failure to open the direct channel', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: 'bot-user' }))
      .mockResolvedValueOnce(new Response('no such user', { status: 404 }));

    const result = await settle(postDirectMessage('mattermost-user', 'hello'));

    expect(result).toEqual({
      ok: false,
      error: 'Mattermost HTTP 404: no such user',
    });
    expect(callUrls()).toHaveLength(2);
  });
});
