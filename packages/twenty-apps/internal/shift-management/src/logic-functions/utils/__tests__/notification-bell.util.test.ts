import { describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { listBellNotifications } from '../list-bell-notifications.util';
import { markNotificationsRead } from '../mark-notifications-read.util';

const OWN_ROWS = { recipientMemberId: { eq: 'member-1' } };

const buildClient = ({
  query = {},
  mutation = {},
}: {
  query?: Record<string, unknown>;
  mutation?: Record<string, unknown>;
}) => ({
  query: vi.fn(async (_request: Record<string, unknown>) => query),
  mutation: vi.fn(async (_request: Record<string, unknown>) => mutation),
});

describe('listBellNotifications', () => {
  it("reads only the caller's rows, newest first, 50 at most", async () => {
    const client = buildClient({
      query: {
        shiftNotifications: { totalCount: 0, edges: [] },
      },
    });

    await listBellNotifications(client as ApiClient, 'member-1');

    const [latestRequest, unreadRequest] = client.query.mock.calls.map(
      ([request]) =>
        (request as { shiftNotifications: { __args: Record<string, unknown> } })
          .shiftNotifications.__args,
    );

    expect(latestRequest).toEqual({
      filter: OWN_ROWS,
      orderBy: [{ createdAt: 'DescNullsLast' }],
      first: 50,
    });
    expect(unreadRequest.filter).toEqual({
      and: [OWN_ROWS, { readAt: { is: 'NULL' } }],
    });
  });

  it('returns the rows and the unread count', async () => {
    const node = { id: 'n1', title: 'Hello' };
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          shiftNotifications: { edges: [{ node }] },
        })
        .mockResolvedValueOnce({
          shiftNotifications: { totalCount: 7, edges: [] },
        }),
      mutation: vi.fn(),
    };

    expect(
      await listBellNotifications(client as ApiClient, 'member-1'),
    ).toEqual({ notifications: [node], unreadCount: 7 });
  });
});

describe('markNotificationsRead', () => {
  const readFilter = (client: ReturnType<typeof buildClient>) =>
    (
      client.mutation.mock.calls[0][0] as {
        updateShiftNotifications: {
          __args: { filter: unknown; data: unknown };
        };
      }
    ).updateShiftNotifications.__args;

  it("marks only the caller's unread rows among the given ids", async () => {
    const client = buildClient({
      mutation: { updateShiftNotifications: [{ id: 'a' }] },
    });

    const markedCount = await markNotificationsRead(client as ApiClient, {
      memberId: 'member-1',
      ids: ['a', 'b'],
      all: false,
    });

    expect(markedCount).toBe(1);
    expect(readFilter(client).filter).toEqual({
      and: [OWN_ROWS, { readAt: { is: 'NULL' } }, { id: { in: ['a', 'b'] } }],
    });
    expect(readFilter(client).data).toEqual({
      readAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
  });

  it("marks all of the caller's unread rows, and nobody else's", async () => {
    const client = buildClient({
      mutation: { updateShiftNotifications: [{ id: 'a' }, { id: 'b' }] },
    });

    const markedCount = await markNotificationsRead(client as ApiClient, {
      memberId: 'member-1',
      ids: [],
      all: true,
    });

    expect(markedCount).toBe(2);
    expect(readFilter(client).filter).toEqual({
      and: [OWN_ROWS, { readAt: { is: 'NULL' } }],
    });
  });
});
