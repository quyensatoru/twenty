import { CRM_BASE_URL_VARIABLE } from '../../constants/application-variable-names';
import { SHIFT_NOTIFICATION_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import { type ShiftNotificationRow } from '../../types/shift-notification-row';
import { buildNotificationMessage } from '../../utils/build-notification-message.util';
import {
  type NotificationDraft,
  type NotificationRecipients,
  planNotification,
} from '../../utils/plan-notification.util';
import { listShiftMembers } from './list-shift-members.util';
import {
  isMattermostConfigured,
  postDirectMessage,
  postToChannel,
  readBotUserId,
  readCtvChannelId,
  type MattermostBotUserResult,
  type MattermostResult,
} from './mattermost-client.util';
import { readApplicationVariable } from './read-application-variable.util';
import { resolveCsShiftPagePath } from './resolve-cs-shift-page-path.util';

export type NotifyInput = {
  kind: string;
  title: string;
  body: string;
  link?: string | null;
  recipients: NotificationRecipients;
  includeCtvGroup: boolean;
  // Required: without one a cron tick that runs twice notifies twice.
  dedupeKey: string;
  // Who caused this; null for the system. The actor is never a recipient.
  actorMemberId: string | null;
  // Left out even when `recipients` names them (a member being removed).
  excludedMemberIds?: string[];
};

type DeliveryTarget =
  | { kind: 'skip' }
  | { kind: 'channel'; channelId: string }
  | { kind: 'direct'; mattermostUserId: string };

const listExistingDedupeKeys = async (
  client: ApiClient,
  dedupeKeys: string[],
): Promise<string[]> => {
  if (dedupeKeys.length === 0) {
    return [];
  }

  const { shiftNotifications } = (await client.query({
    shiftNotifications: {
      __args: {
        filter: { dedupeKey: { in: dedupeKeys } },
        first: dedupeKeys.length,
      },
      edges: { node: { dedupeKey: true } },
    },
  })) as { shiftNotifications: Connection<{ dedupeKey: string | null }> };

  return (shiftNotifications?.edges ?? []).flatMap((edge) =>
    edge.node.dedupeKey === null ? [] : [edge.node.dedupeKey],
  );
};

// A member without a Mattermost id gets the bell only (edge 23); so does
// everyone while the bot is not configured.
const resolveDeliveryTarget = (
  draft: NotificationDraft,
  members: ShiftMemberRow[],
): DeliveryTarget => {
  if (!isMattermostConfigured()) {
    return { kind: 'skip' };
  }

  if (draft.recipientMemberId === null) {
    const channelId = readCtvChannelId();

    return channelId.length === 0
      ? { kind: 'skip' }
      : { kind: 'channel', channelId };
  }

  const mattermostUserId = members.find(
    (member) =>
      member.memberId === draft.recipientMemberId &&
      member.isActive &&
      member.mattermostUserId !== null &&
      member.mattermostUserId.length > 0,
  )?.mattermostUserId;

  return mattermostUserId === undefined || mattermostUserId === null
    ? { kind: 'skip' }
    : { kind: 'direct', mattermostUserId };
};

const deliver = async (
  target: Exclude<DeliveryTarget, { kind: 'skip' }>,
  message: string,
  lookUpBotUserId: () => Promise<MattermostBotUserResult>,
): Promise<MattermostResult> => {
  if (target.kind === 'channel') {
    return postToChannel(target.channelId, message);
  }

  const bot = await lookUpBotUserId();

  return bot.ok
    ? postDirectMessage(target.mattermostUserId, message, bot.botUserId)
    : bot;
};

const createBellRow = async (
  client: ApiClient,
  data: Record<string, unknown>,
): Promise<ShiftNotificationRow> => {
  const { createShiftNotification } = (await client.mutation({
    createShiftNotification: {
      __args: { data },
      ...SHIFT_NOTIFICATION_SELECTION,
    },
  })) as { createShiftNotification: ShiftNotificationRow };

  return createShiftNotification;
};

const recordDelivery = async (
  client: ApiClient,
  row: ShiftNotificationRow,
  result: MattermostResult,
): Promise<ShiftNotificationRow> => {
  const { updateShiftNotification } = (await client.mutation({
    updateShiftNotification: {
      __args: {
        id: row.id,
        data: result.ok
          ? { mattermostStatus: 'SENT' }
          : { mattermostStatus: 'FAILED', mattermostError: result.error },
      },
      ...SHIFT_NOTIFICATION_SELECTION,
    },
  })) as { updateShiftNotification: ShiftNotificationRow };

  return updateShiftNotification;
};

// Bell rows first, then Mattermost, so a failing or missing bot never costs a
// bell entry. A send failure is recorded on the row and never thrown. A failed
// insert or write-back is thrown only after every row already written has been
// delivered, because its dedupe key would block any later resend.
export const notify = async (
  client: ApiClient,
  input: NotifyInput,
): Promise<ShiftNotificationRow[]> => {
  const members = await listShiftMembers(client);
  const planInput = {
    recipients: input.recipients,
    includeCtvGroup: input.includeCtvGroup,
    actorMemberId: input.actorMemberId,
    excludedMemberIds: input.excludedMemberIds,
    members,
    dedupeKey: input.dedupeKey,
  };

  // The first pass only names the keys to look up.
  const candidateDrafts = planNotification({
    ...planInput,
    existingKeys: [],
  }).rows;
  const existingKeys = await listExistingDedupeKeys(
    client,
    candidateDrafts.map((draft) => draft.dedupeKey),
  );
  const { rows: drafts } = planNotification({ ...planInput, existingKeys });

  const link = input.link ?? null;
  const crmBaseUrl = readApplicationVariable(CRM_BASE_URL_VARIABLE);
  const message = buildNotificationMessage({
    title: input.title,
    body: input.body,
    link,
    crmBaseUrl,
    pagePath:
      drafts.length > 0 &&
      link !== null &&
      link.length > 0 &&
      crmBaseUrl.length > 0
        ? await resolveCsShiftPagePath()
        : '',
  });

  const written: { row: ShiftNotificationRow; target: DeliveryTarget }[] = [];
  let insertFailure: { error: unknown } | null = null;

  for (const draft of drafts) {
    const target = resolveDeliveryTarget(draft, members);

    try {
      const row = await createBellRow(client, {
        recipientMemberId: draft.recipientMemberId,
        kind: input.kind,
        title: input.title,
        body: input.body,
        linkPath: input.link ?? null,
        dedupeKey: draft.dedupeKey,
        ...(target.kind === 'skip' ? { mattermostStatus: 'SKIPPED' } : {}),
      });

      written.push({ row, target });
    } catch (error) {
      // The unique index refused it: another tick wrote this key since the
      // lookup. A failed re-check counts as "not a duplicate".
      const isDuplicate =
        (
          await listExistingDedupeKeys(client, [draft.dedupeKey]).catch(
            () => [],
          )
        ).length > 0;

      if (isDuplicate) {
        continue;
      }

      insertFailure = { error };
      break;
    }
  }

  // One bot lookup shared by every direct message of this call.
  let botUserLookup: Promise<MattermostBotUserResult> | null = null;
  const lookUpBotUserId = () => (botUserLookup ??= readBotUserId());

  const outcomes = await Promise.allSettled(
    written.map(async ({ row, target }) =>
      target.kind === 'skip'
        ? row
        : recordDelivery(
            client,
            row,
            await deliver(target, message, lookUpBotUserId),
          ),
    ),
  );

  if (insertFailure !== null) {
    throw insertFailure.error;
  }

  const rows: ShiftNotificationRow[] = [];
  let deliveryFailure: { error: unknown } | null = null;

  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled') {
      rows.push(outcome.value);
    } else {
      deliveryFailure ??= { error: outcome.reason };
    }
  }

  if (deliveryFailure !== null) {
    throw deliveryFailure.error;
  }

  return rows;
};
