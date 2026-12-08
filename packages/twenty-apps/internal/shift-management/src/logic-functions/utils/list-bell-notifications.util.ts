import { SHIFT_NOTIFICATION_BELL_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftNotificationBellEntry } from '../../types/shift-notification-bell-entry';

const BELL_LIST_LIMIT = 50;

// Always filtered by the caller's id: the bell never shows the group post or
// anyone else's row.
export const listBellNotifications = async (
  client: ApiClient,
  memberId: string,
): Promise<{
  notifications: ShiftNotificationBellEntry[];
  unreadCount: number;
}> => {
  const ownRows = { recipientMemberId: { eq: memberId } };

  const [latest, unread] = await Promise.all([
    client.query({
      shiftNotifications: {
        __args: {
          filter: ownRows,
          orderBy: [{ createdAt: 'DescNullsLast' }],
          first: BELL_LIST_LIMIT,
        },
        edges: { node: SHIFT_NOTIFICATION_BELL_SELECTION },
      },
    }),
    client.query({
      shiftNotifications: {
        __args: {
          filter: { and: [ownRows, { readAt: { is: 'NULL' } }] },
          first: 1,
        },
        totalCount: true,
        edges: { node: { id: true } },
      },
    }),
  ]);

  const latestConnection = (
    latest as { shiftNotifications: Connection<ShiftNotificationBellEntry> }
  ).shiftNotifications;
  const unreadConnection = (
    unread as { shiftNotifications: Connection<{ id: string }> }
  ).shiftNotifications;

  return {
    notifications: (latestConnection?.edges ?? []).map((edge) => edge.node),
    unreadCount: unreadConnection?.totalCount ?? 0,
  };
};
