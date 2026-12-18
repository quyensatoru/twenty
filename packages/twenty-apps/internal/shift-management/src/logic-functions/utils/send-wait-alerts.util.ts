import { CRISP_RESPONSE_WAIT_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type CrispMessageRow } from '../../types/crisp-message-row';
import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { type ShiftSettings } from '../../types/shift-settings';
import { buildCrispConversationUrl } from '../../utils/build-crisp-conversation-url.util';
import { findWaitEnd } from '../../utils/compute-response-waits.util';
import { formatIctDateTime } from '../../utils/format-ict-date-time.util';
import { planWaitAlerts } from '../../utils/plan-wait-alerts.util';
import { minutesBetween } from '../../utils/shift-instant.util';
import { listAllPages } from './list-all-pages.util';
import { notify } from './notify.util';
import { listAllCrispRecords } from './read-crisp-records.util';

const CRISP_WAIT_ALERT_KIND = 'CRISP_VERY_SLOW_WAIT';

const listUnansweredWaits = (
  client: ApiClient,
): Promise<CrispResponseWaitRow[]> =>
  listAllPages<CrispResponseWaitRow>({
    client,
    queryName: 'crispResponseWaits',
    filter: {
      and: [
        { level: { eq: 'PENDING' } },
        { endedAt: { is: 'NULL' } },
        { ignoredAt: { is: 'NULL' } },
        { alertSentAt: { is: 'NULL' } },
        { isOutsideShift: { eq: false } },
      ],
    },
    orderBy: [{ customerMessageAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: CRISP_RESPONSE_WAIT_SELECTION,
  });

// The stored row lags up to one sync run behind Crisp, so the thread itself
// says whether someone already answered.
const isAlreadyAnswered = async (
  conversationId: string | null,
  customerMessageAt: string,
): Promise<boolean> => {
  if (conversationId === null) {
    return false;
  }

  const messages = await listAllCrispRecords<CrispMessageRow>({
    objectName: 'crispMessages',
    filter: {
      and: [
        { conversationId: { eq: conversationId } },
        { sentAt: { gte: customerMessageAt } },
      ],
    },
    orderBy: [{ sentAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
  });

  return findWaitEnd(messages, customerMessageAt) !== null;
};

// The minute tick's Crisp step (AC-21): the shift's CS and the managers hear
// about a customer unanswered past `verySlowReplyMinutes`. Both sends share one
// dedupe key, so a CS who is also a manager gets one entry. A wait answered
// since the last sync is skipped and left for the sync to close.
export const sendWaitAlerts = async ({
  client,
  now,
  settings,
}: {
  client: ApiClient;
  now: Date;
  settings: Pick<ShiftSettings, 'verySlowReplyMinutes'>;
}): Promise<number> => {
  const waits = await listUnansweredWaits(client);
  const waitById = new Map(waits.map((wait) => [wait.id, wait]));
  const alerts = planWaitAlerts({ waits, now, settings });
  let sentCount = 0;

  for (const { waitId, dedupeKey } of alerts) {
    const wait = waitById.get(waitId);

    if (wait === undefined || wait.customerMessageAt === null) {
      continue;
    }

    if (
      await isAlreadyAnswered(wait.crispConversationId, wait.customerMessageAt)
    ) {
      continue;
    }

    const crispUrl = buildCrispConversationUrl(wait);
    const message = {
      kind: CRISP_WAIT_ALERT_KIND,
      title: `Khách chờ trả lời quá ${settings.verySlowReplyMinutes} phút`,
      body: [
        `${wait.appName ?? 'Chatwoot'} · ${wait.shopDomain ?? 'Chưa rõ store'}`,
        `Khách nhắn lúc ${formatIctDateTime(new Date(wait.customerMessageAt))}, đã chờ ${minutesBetween(wait.customerMessageAt, now.toISOString())} phút.`,
        ...(crispUrl === null ? [] : [`Mở hội thoại: ${crispUrl}`]),
      ].join('\n'),
      link: '#tab=crisp',
      includeCtvGroup: false,
      dedupeKey,
      actorMemberId: null,
    };
    const memberIds = wait.memberIds ?? [];

    if (memberIds.length > 0) {
      await notify(client, { ...message, recipients: memberIds });
    }

    await notify(client, { ...message, recipients: 'MANAGERS' });
    await client.mutation({
      updateCrispResponseWait: {
        __args: { id: wait.id, data: { alertSentAt: now.toISOString() } },
        id: true,
      },
    });
    sentCount += 1;
  }

  return sentCount;
};
