import { type ApiClient } from '../../types/api-client';
import { type NotificationRecipients } from '../../utils/plan-notification.util';
import { notify } from './notify.util';

// The change is already saved: a failed notice must not report it as failed.
export const notifyBonus = async (
  client: ApiClient,
  input: {
    title: string;
    body: string;
    recipients: NotificationRecipients;
    dedupeKey: string;
    actorMemberId: string;
  },
): Promise<void> => {
  try {
    await notify(client, {
      ...input,
      kind: 'BONUS',
      link: '#tab=bonus',
      includeCtvGroup: false,
      dedupeKey: `bonus:${input.dedupeKey}`,
    });
  } catch {
    return;
  }
};
