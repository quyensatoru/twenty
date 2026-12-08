import { type ApiClient } from '../../types/api-client';

// One row per change a manager may later ask "who did this" about. A null
// actor is the system (a cron tick or an automatic approval).
export const writeActivityLog = async (
  client: ApiClient,
  {
    actorMemberId,
    action,
    entity,
    entityId,
    summary,
    oldValue = null,
    newValue = null,
  }: {
    actorMemberId: string | null;
    action: string;
    entity: string;
    entityId: string;
    summary: string;
    oldValue?: Record<string, unknown> | null;
    newValue?: Record<string, unknown> | null;
  },
): Promise<void> => {
  await client.mutation({
    createShiftActivityLog: {
      __args: {
        data: {
          actorMemberId,
          action,
          entity,
          entityId,
          summary,
          oldValue,
          newValue,
        },
      },
      id: true,
    },
  });
};
