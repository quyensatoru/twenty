import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type ShiftMemberRow } from '../../../types/shift-member-row';
import { type ShiftNotificationRow } from '../../../types/shift-notification-row';
import {
  isMattermostConfigured,
  postDirectMessage,
  postToChannel,
  readBotUserId,
  readCtvChannelId,
} from '../mattermost-client.util';
import { notify } from '../notify.util';
import { resolveCsShiftPagePath } from '../resolve-cs-shift-page-path.util';

vi.mock('../resolve-cs-shift-page-path.util', () => ({
  resolveCsShiftPagePath: vi.fn(),
}));

vi.mock('../mattermost-client.util', () => ({
  isMattermostConfigured: vi.fn(),
  readCtvChannelId: vi.fn(),
  readBotUserId: vi.fn(),
  postDirectMessage: vi.fn(),
  postToChannel: vi.fn(),
}));

const buildMember = (
  memberId: string,
  role: string,
  mattermostUserId: string | null = `mm-${memberId}`,
): ShiftMemberRow => ({
  id: `row-${memberId}`,
  memberId,
  memberRole: role,
  crispName: null,
  mattermostUserId,
  isActive: true,
  leftAt: null,
});

type FakeState = {
  members: ShiftMemberRow[];
  notifications: ShiftNotificationRow[];
  events: string[];
};

const buildFakeClient = (state: FakeState): ApiClient => ({
  query: vi.fn(async (request: Record<string, unknown>) => {
    if ('shiftMembers' in request) {
      return {
        shiftMembers: { edges: state.members.map((node) => ({ node })) },
      };
    }

    const { __args } = request.shiftNotifications as {
      __args: { filter: { dedupeKey: { in: string[] } } };
    };

    return {
      shiftNotifications: {
        edges: state.notifications
          .filter((row) =>
            __args.filter.dedupeKey.in.includes(row.dedupeKey ?? ''),
          )
          .map((node) => ({ node })),
      },
    };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    if ('createShiftNotification' in request) {
      const { data } = (
        request.createShiftNotification as { __args: { data: object } }
      ).__args;
      const row = {
        id: `notification-${state.notifications.length + 1}`,
        readAt: null,
        mattermostStatus: null,
        mattermostError: null,
        createdAt: '2026-12-07T01:00:00.000Z',
        ...data,
      } as ShiftNotificationRow;

      state.notifications.push(row);
      state.events.push('create');

      return { createShiftNotification: row };
    }

    const { id, data } = (
      request.updateShiftNotification as {
        __args: { id: string; data: object };
      }
    ).__args;
    const row = state.notifications.find((candidate) => candidate.id === id)!;

    Object.assign(row, data);

    return { updateShiftNotification: row };
  }),
});

let state: FakeState;
let client: ApiClient;

const send = (
  overrides: Partial<Parameters<typeof notify>[1]> = {},
): ReturnType<typeof notify> =>
  notify(client, {
    kind: 'shift.cancelled',
    title: 'Shift cancelled',
    body: 'Lan cancelled the Tối shift.',
    link: '#tab=schedule&shift=shift-1',
    recipients: 'MANAGERS',
    includeCtvGroup: false,
    dedupeKey: 'shift.cancelled:shift-1',
    actorMemberId: null,
    ...overrides,
  });

const failNthCreate = (nth: number, error: Error) => {
  const mutation = vi.mocked(client.mutation);
  const original = mutation.getMockImplementation()!;
  let createCount = 0;

  mutation.mockImplementation(async (request) => {
    if ('createShiftNotification' in request && ++createCount === nth) {
      throw error;
    }

    return original(request);
  });
};

const failUpdateOf = (notificationId: string, error: Error) => {
  const mutation = vi.mocked(client.mutation);
  const original = mutation.getMockImplementation()!;

  mutation.mockImplementation(async (request) => {
    const update = request.updateShiftNotification as
      | { __args: { id: string } }
      | undefined;

    if (update?.__args.id === notificationId) {
      throw error;
    }

    return original(request);
  });
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  state = {
    members: [
      buildMember('manager-1', 'MANAGER'),
      buildMember('manager-2', 'MANAGER', null),
      buildMember('cs-1', 'CS'),
    ],
    notifications: [],
    events: [],
  };
  client = buildFakeClient(state);
  vi.mocked(isMattermostConfigured).mockReturnValue(true);
  vi.mocked(readCtvChannelId).mockReturnValue('ctv-channel');
  vi.mocked(readBotUserId).mockResolvedValue({
    ok: true,
    botUserId: 'bot-user',
  });
  vi.mocked(postDirectMessage).mockImplementation(async () => {
    state.events.push('post');

    return { ok: true };
  });
  vi.mocked(postToChannel).mockImplementation(async () => {
    state.events.push('post');

    return { ok: true };
  });
});

describe('notify', () => {
  it('writes one bell row per recipient, keyed <dedupeKey>:<recipient>', async () => {
    await send();

    expect(state.notifications.map((row) => row.recipientMemberId)).toEqual([
      'manager-1',
      'manager-2',
    ]);
    expect(state.notifications[0]).toMatchObject({
      kind: 'shift.cancelled',
      title: 'Shift cancelled',
      body: 'Lan cancelled the Tối shift.',
      linkPath: '#tab=schedule&shift=shift-1',
      dedupeKey: 'shift.cancelled:shift-1:manager-1',
    });
  });

  it('returns the written rows in recipient order, skipped or sent', async () => {
    const written = await send({ recipients: ['manager-2', 'manager-1'] });

    expect(
      written.map((row) => [row.recipientMemberId, row.mattermostStatus]),
    ).toEqual([
      ['manager-2', 'SKIPPED'],
      ['manager-1', 'SENT'],
    ]);
  });

  it('does not notify the actor', async () => {
    await send({ actorMemberId: 'manager-1' });

    expect(state.notifications.map((row) => row.recipientMemberId)).toEqual([
      'manager-2',
    ]);
  });

  it('sends a direct message and records SENT', async () => {
    await send({ recipients: ['manager-1'] });

    expect(postDirectMessage).toHaveBeenCalledWith(
      'mm-manager-1',
      expect.stringContaining('Shift cancelled'),
      'bot-user',
    );
    expect(state.notifications[0].mattermostStatus).toBe('SENT');
  });

  it('links the message to the CS Shift page when CRM_BASE_URL is set', async () => {
    vi.stubEnv('CRM_BASE_URL', 'https://crm.example.com');
    vi.mocked(resolveCsShiftPagePath).mockResolvedValue('/page/layout-1');

    await send({ recipients: ['manager-1'] });

    expect(postDirectMessage).toHaveBeenCalledWith(
      'mm-manager-1',
      expect.stringContaining(
        'https://crm.example.com/page/layout-1#tab=schedule&shift=shift-1',
      ),
      'bot-user',
    );
  });

  it('falls back to the CRM home when the page cannot be resolved', async () => {
    vi.stubEnv('CRM_BASE_URL', 'https://crm.example.com');
    vi.mocked(resolveCsShiftPagePath).mockResolvedValue('');

    await send({ recipients: ['manager-1'] });

    expect(postDirectMessage).toHaveBeenCalledWith(
      'mm-manager-1',
      expect.stringContaining(
        'https://crm.example.com#tab=schedule&shift=shift-1',
      ),
      'bot-user',
    );
  });

  it('does not look the page up without CRM_BASE_URL', async () => {
    await send({ recipients: ['manager-1'] });

    expect(resolveCsShiftPagePath).not.toHaveBeenCalled();
  });

  it('skips Mattermost for a member without a Mattermost user id but keeps the bell row', async () => {
    await send({ recipients: ['manager-2'] });

    expect(postDirectMessage).not.toHaveBeenCalled();
    expect(state.notifications).toHaveLength(1);
    expect(state.notifications[0].mattermostStatus).toBe('SKIPPED');
  });

  it('skips Mattermost for a recipient who has no member row', async () => {
    await send({ recipients: ['workspace-admin'] });

    expect(postDirectMessage).not.toHaveBeenCalled();
    expect(state.notifications[0].mattermostStatus).toBe('SKIPPED');
  });

  it('skips every Mattermost post when Mattermost is not configured', async () => {
    vi.mocked(isMattermostConfigured).mockReturnValue(false);

    await send({ includeCtvGroup: true });

    expect(postDirectMessage).not.toHaveBeenCalled();
    expect(postToChannel).not.toHaveBeenCalled();
    expect(state.notifications).toHaveLength(3);
    expect(state.notifications.map((row) => row.mattermostStatus)).toEqual([
      'SKIPPED',
      'SKIPPED',
      'SKIPPED',
    ]);
  });

  it('records a failed send on the row and still resolves', async () => {
    vi.mocked(postDirectMessage).mockResolvedValue({
      ok: false,
      error: 'Mattermost HTTP 503: down',
    });

    await expect(send({ recipients: ['manager-1'] })).resolves.toHaveLength(1);

    expect(state.notifications[0]).toMatchObject({
      mattermostStatus: 'FAILED',
      mattermostError: 'Mattermost HTTP 503: down',
    });
  });

  it('keeps sending to the others when one send fails', async () => {
    vi.mocked(postDirectMessage).mockResolvedValueOnce({
      ok: false,
      error: 'down',
    });

    await send({ recipients: ['manager-1', 'cs-1'] });

    expect(state.notifications.map((row) => row.mattermostStatus)).toEqual([
      'FAILED',
      'SENT',
    ]);
  });

  it('writes every bell row before the first Mattermost post', async () => {
    await send({ recipients: ['manager-1', 'cs-1'] });

    expect(state.events).toEqual(['create', 'create', 'post', 'post']);
  });

  describe('CTV group', () => {
    it('writes a row with no recipient and posts it to the CTV channel', async () => {
      await send({ recipients: [], includeCtvGroup: true });

      expect(state.notifications).toHaveLength(1);
      expect(state.notifications[0]).toMatchObject({
        recipientMemberId: null,
        dedupeKey: 'shift.cancelled:shift-1:ctv',
        mattermostStatus: 'SENT',
      });
      expect(postToChannel).toHaveBeenCalledWith(
        'ctv-channel',
        expect.stringContaining('Shift cancelled'),
      );
    });

    it('skips the post when no CTV channel is configured', async () => {
      vi.mocked(readCtvChannelId).mockReturnValue('');

      await send({ recipients: [], includeCtvGroup: true });

      expect(postToChannel).not.toHaveBeenCalled();
      expect(state.notifications[0].mattermostStatus).toBe('SKIPPED');
    });
  });

  describe('dedupe', () => {
    it('writes and sends nothing the second time for the same dedupeKey', async () => {
      await send({ includeCtvGroup: true });

      const rowCount = state.notifications.length;
      const postCount =
        vi.mocked(postDirectMessage).mock.calls.length +
        vi.mocked(postToChannel).mock.calls.length;

      const second = await send({ includeCtvGroup: true });

      expect(second).toEqual([]);
      expect(state.notifications).toHaveLength(rowCount);
      expect(
        vi.mocked(postDirectMessage).mock.calls.length +
          vi.mocked(postToChannel).mock.calls.length,
      ).toBe(postCount);
    });

    it('sends only to the recipients added since the first call', async () => {
      await send({ recipients: ['manager-1'] });
      await send({ recipients: ['manager-1', 'cs-1'] });

      expect(state.notifications.map((row) => row.recipientMemberId)).toEqual([
        'manager-1',
        'cs-1',
      ]);
    });

    it('skips a row another tick wrote between the lookup and the insert', async () => {
      vi.mocked(client.mutation).mockImplementationOnce(async () => {
        state.notifications.push({
          id: 'other-tick',
          dedupeKey: 'shift.cancelled:shift-1:manager-1',
        } as ShiftNotificationRow);

        throw new Error('duplicate key value violates unique constraint');
      });

      const written = await send({ recipients: ['manager-1', 'cs-1'] });

      expect(written.map((row) => row.recipientMemberId)).toEqual(['cs-1']);
    });

    it('rethrows a failed insert that is not a duplicate', async () => {
      vi.mocked(client.mutation).mockRejectedValueOnce(
        new Error('database unavailable'),
      );

      await expect(send({ recipients: ['manager-1'] })).rejects.toThrow(
        'database unavailable',
      );
    });
  });
});

describe('notify when a write fails part-way', () => {
  it('still posts and records the rows already written, then rejects with the insert error', async () => {
    failNthCreate(2, new Error('database unavailable'));

    await expect(send({ recipients: ['manager-1', 'cs-1'] })).rejects.toThrow(
      'database unavailable',
    );

    expect(state.notifications).toHaveLength(1);
    expect(postDirectMessage).toHaveBeenCalledTimes(1);
    expect(postDirectMessage).toHaveBeenCalledWith(
      'mm-manager-1',
      expect.any(String),
      'bot-user',
    );
    expect(state.notifications[0]).toMatchObject({
      recipientMemberId: 'manager-1',
      mattermostStatus: 'SENT',
    });
  });

  it('writes no later rows after the failure, so a retry can still write them', async () => {
    failNthCreate(1, new Error('database unavailable'));

    await expect(
      send({ recipients: ['manager-1', 'cs-1'], includeCtvGroup: true }),
    ).rejects.toThrow('database unavailable');

    expect(state.notifications).toEqual([]);
    expect(postDirectMessage).not.toHaveBeenCalled();
    expect(postToChannel).not.toHaveBeenCalled();
  });

  it('throws the insert error, not a failed duplicate check, when the check also fails', async () => {
    failNthCreate(1, new Error('database unavailable'));

    const query = vi.mocked(client.query);
    const original = query.getMockImplementation()!;
    let queryCount = 0;

    query.mockImplementation(async (request) => {
      // 1: members, 2: existing keys, 3: the duplicate check after the failed insert.
      if (++queryCount === 3) {
        throw new Error('lookup failed');
      }

      return original(request);
    });

    await expect(send({ recipients: ['manager-1'] })).rejects.toThrow(
      'database unavailable',
    );
  });

  it('lets one failed status write-back not stop the other deliveries, then rejects', async () => {
    failUpdateOf('notification-1', new Error('write-back failed'));

    // The second write-back finishes after the first has already failed.
    const mutation = vi.mocked(client.mutation);
    const failing = mutation.getMockImplementation()!;

    mutation.mockImplementation(async (request) => {
      const update = request.updateShiftNotification as
        | { __args: { id: string } }
        | undefined;

      if (update?.__args.id === 'notification-2') {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }

      return failing(request);
    });

    await expect(send({ recipients: ['manager-1', 'cs-1'] })).rejects.toThrow(
      'write-back failed',
    );

    expect(postDirectMessage).toHaveBeenCalledTimes(2);
    expect(state.notifications[1]).toMatchObject({
      recipientMemberId: 'cs-1',
      mattermostStatus: 'SENT',
    });
  });

  it('prefers the insert error when a write-back fails as well', async () => {
    failNthCreate(2, new Error('database unavailable'));
    failUpdateOf('notification-1', new Error('write-back failed'));

    await expect(send({ recipients: ['manager-1', 'cs-1'] })).rejects.toThrow(
      'database unavailable',
    );
  });
});

describe('notify bot user lookup', () => {
  it('looks the bot up once for several direct messages', async () => {
    await send({ recipients: ['manager-1', 'cs-1'] });

    expect(readBotUserId).toHaveBeenCalledTimes(1);
    expect(postDirectMessage).toHaveBeenCalledTimes(2);
  });

  it('does not look it up when nothing is sent as a direct message', async () => {
    await send({ recipients: ['manager-2'], includeCtvGroup: true });

    expect(readBotUserId).not.toHaveBeenCalled();
  });

  it('records the lookup failure on the direct rows and still posts the group row', async () => {
    vi.mocked(readBotUserId).mockResolvedValue({
      ok: false,
      error: 'Mattermost HTTP 401: unauthorized',
    });

    await send({ recipients: ['manager-1', 'cs-1'], includeCtvGroup: true });

    expect(postDirectMessage).not.toHaveBeenCalled();
    expect(postToChannel).toHaveBeenCalledTimes(1);
    expect(
      state.notifications.map((row) => [
        row.recipientMemberId,
        row.mattermostStatus,
        row.mattermostError,
      ]),
    ).toEqual([
      ['manager-1', 'FAILED', 'Mattermost HTTP 401: unauthorized'],
      ['cs-1', 'FAILED', 'Mattermost HTTP 401: unauthorized'],
      [null, 'SENT', null],
    ]);
  });
});

describe('notify with a failing Mattermost', () => {
  it('never writes the bot token into the row, even when the server echoes it', async () => {
    const actualClient = await vi.importActual<
      typeof import('../mattermost-client.util')
    >('../mattermost-client.util');

    vi.mocked(readBotUserId).mockImplementation(actualClient.readBotUserId);
    vi.mocked(postDirectMessage).mockImplementation(
      actualClient.postDirectMessage,
    );
    vi.stubEnv('MATTERMOST_BASE_URL', 'https://chat.example.com');
    vi.stubEnv('MATTERMOST_BOT_TOKEN', 'secret-bot-token');
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('Invalid token: secret-bot-token', { status: 401 }),
      ),
    );

    await send({ recipients: ['manager-1'] });

    expect(state.notifications[0].mattermostStatus).toBe('FAILED');
    expect(state.notifications[0].mattermostError).toContain('401');
    expect(JSON.stringify(state.notifications)).not.toContain(
      'secret-bot-token',
    );
  });
});
