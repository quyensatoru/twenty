import { type ApiClient } from '../../types/api-client';

// The recipient filter is part of the write itself, so an id that belongs to
// someone else matches nothing instead of being checked and then updated.
export const markNotificationsRead = async (
  client: ApiClient,
  { memberId, ids, all }: { memberId: string; ids: string[]; all: boolean },
): Promise<number> => {
  const { updateShiftNotifications } = (await client.mutation({
    updateShiftNotifications: {
      __args: {
        filter: {
          and: [
            { recipientMemberId: { eq: memberId } },
            { readAt: { is: 'NULL' } },
            ...(all ? [] : [{ id: { in: ids } }]),
          ],
        },
        data: { readAt: new Date().toISOString() },
      },
      id: true,
    },
  })) as { updateShiftNotifications: { id: string }[] | null };

  return updateShiftNotifications?.length ?? 0;
};
