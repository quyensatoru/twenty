import {
  CRISP_SYNC_BATCHES_PER_RUN,
  CRISP_SYNC_CONVERSATION_BATCH_SIZE,
  CRISP_SYNC_CONVERSATIONS_PER_MESSAGE_READ,
  CRISP_SYNC_REPLAY_HORIZON_DAYS,
  RECORD_WRITE_BATCH_SIZE,
} from '../../constants/query-limits';
import {
  CRISP_RESPONSE_WAIT_SELECTION,
  CRISP_SHIFT_SELECTION,
} from '../../constants/record-selections';
import { SHIFT_SETTING_NAME } from '../../constants/shift-setting-name';
import { type ApiClient } from '../../types/api-client';
import { type CrispConversationRow } from '../../types/crisp-conversation-row';
import { type CrispMessageRow } from '../../types/crisp-message-row';
import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { type CrispShiftRow } from '../../types/crisp-shift-row';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import { type ShiftSettings } from '../../types/shift-settings';
import {
  computeResponseWaits,
  findActiveShiftsAt,
  type WaitDraft,
} from '../../utils/compute-response-waits.util';
import { mergeShiftSettings } from '../../utils/merge-shift-settings.util';
import { readErrorMessage } from '../../utils/read-error-message.util';
import {
  pickReplayWindow,
  planWaitWrites,
  type WaitWritePlan,
} from '../../utils/plan-wait-writes.util';
import { fetchShiftSettingRow } from './fetch-shift-setting-row.util';
import { listAllPages } from './list-all-pages.util';
import { listShiftMembers } from './list-shift-members.util';
import {
  type CrispSyncBatch,
  planCrispSyncBatches,
} from './plan-crisp-sync-batches.util';
import {
  listAllCrispRecords,
  listCrispRecordsWhereIn,
} from './read-crisp-records.util';
import {
  type CrispSyncCursor,
  readNewCrispMessages,
} from './read-new-crisp-messages.util';
import {
  type AppReviewSyncSummary,
  syncAppReviews,
} from './sync-app-reviews.util';

const MILLISECONDS_PER_HOUR = 3_600_000;
const MILLISECONDS_PER_DAY = 24 * MILLISECONDS_PER_HOUR;
// No segment is longer than a day, so a shift covering an instant starts at
// most this long before it.
const MAX_SEGMENT_MILLISECONDS = 24 * MILLISECONDS_PER_HOUR;
// Instants this close together share one shift range query.
const SHIFT_RANGE_QUERY_MAX_MILLISECONDS = 7 * 24 * MILLISECONDS_PER_HOUR;

export type CrispWaitSyncSummary = {
  messages: number;
  conversations: number;
  created: number;
  updated: number;
  deleted: number;
  lateMessages: number;
  isCapped: boolean;
  cursorAt: string | null;
  cursorId: string | null;
  syncedAt: string;
  reviews: AppReviewSyncSummary;
  // Why the review step failed, else null. The run goes on without it.
  reviewError: string | null;
};

const listConversations = async (
  ids: string[],
): Promise<Map<string, CrispConversationRow>> => {
  const rows = await listCrispRecordsWhereIn<CrispConversationRow>({
    objectName: 'crispConversations',
    field: 'id',
    values: ids,
    orderBy: [{ id: 'AscNullsLast' }],
  });

  return new Map(rows.map((row) => [row.id, row]));
};

type ReplayStart = { conversationId: string; from: string };

const chunk = <TItem>(items: TItem[], size: number): TItem[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

const groupByConversation = <TRow>(
  rows: TRow[],
  readConversationId: (row: TRow) => string | null,
): Map<string, TRow[]> => {
  const groups = new Map<string, TRow[]>();

  for (const row of rows) {
    const conversationId = readConversationId(row);

    if (conversationId !== null) {
      groups.set(conversationId, [...(groups.get(conversationId) ?? []), row]);
    }
  }

  return groups;
};

// Waits that a replay from each conversation's first new message may touch:
// still open, ended after it, or opened after it.
const listReplayableWaits = async (
  client: ApiClient,
  starts: ReplayStart[],
): Promise<Map<string, CrispResponseWaitRow[]>> => {
  const rows = await listAllPages<CrispResponseWaitRow>({
    client,
    queryName: 'crispResponseWaits',
    filter: {
      or: starts.map(({ conversationId, from }) => ({
        and: [
          { crispConversationId: { eq: conversationId } },
          {
            or: [
              { endedAt: { is: 'NULL' } },
              { endedAt: { gte: from } },
              { customerMessageAt: { gte: from } },
            ],
          },
        ],
      })),
    },
    orderBy: [{ customerMessageAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: CRISP_RESPONSE_WAIT_SELECTION,
  });

  return groupByConversation(rows, (row) => row.crispConversationId);
};

const listReplayMessages = async (
  starts: ReplayStart[],
): Promise<Map<string, CrispMessageRow[]>> => {
  const rows: CrispMessageRow[] = [];

  for (const group of chunk(
    starts,
    CRISP_SYNC_CONVERSATIONS_PER_MESSAGE_READ,
  )) {
    rows.push(
      ...(await listAllCrispRecords<CrispMessageRow>({
        objectName: 'crispMessages',
        filter: {
          or: group.map(({ conversationId, from }) => ({
            and: [
              { conversationId: { eq: conversationId } },
              { sentAt: { gte: from } },
            ],
          })),
        },
        orderBy: [{ sentAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
      })),
    );
  }

  return groupByConversation(rows, (row) => row.conversationId);
};

// One range query per cluster of instants no more than a week apart, so a
// replay spanning the 35-day horizon stays a handful of reads.
const listShiftsCovering = async (
  client: ApiClient,
  instants: string[],
): Promise<CrispShiftRow[]> => {
  const times = [
    ...new Set(instants.map((instant) => Date.parse(instant))),
  ].sort((left, right) => left - right);
  const clusters: { earliest: number; latest: number }[] = [];

  for (const time of times) {
    const last = clusters[clusters.length - 1];

    if (
      last !== undefined &&
      time - last.earliest <= SHIFT_RANGE_QUERY_MAX_MILLISECONDS
    ) {
      last.latest = time;
    } else {
      clusters.push({ earliest: time, latest: time });
    }
  }

  const byId = new Map<string, CrispShiftRow>();

  for (const { earliest, latest } of clusters) {
    const rows = await listAllPages<CrispShiftRow>({
      client,
      queryName: 'shifts',
      filter: {
        and: [
          {
            startsAt: {
              gte: new Date(earliest - MAX_SEGMENT_MILLISECONDS).toISOString(),
            },
          },
          { startsAt: { lte: new Date(latest).toISOString() } },
        ],
      },
      orderBy: [{ startsAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
      selection: CRISP_SHIFT_SELECTION,
    });

    for (const row of rows) {
      byId.set(row.id, row);
    }
  }

  return [...byId.values()];
};

// One request per kind of write and up to RECORD_WRITE_BATCH_SIZE rows. A batch
// retried after a partial write re-reads what landed, so it plans no duplicate.
const writeWaitPlan = async (
  client: ApiClient,
  plan: WaitWritePlan,
): Promise<void> => {
  for (const rows of chunk(plan.creates, RECORD_WRITE_BATCH_SIZE)) {
    await client.mutation({
      createCrispResponseWaits: { __args: { data: rows }, id: true },
    });
  }

  for (const rows of chunk(plan.updates, RECORD_WRITE_BATCH_SIZE)) {
    await client.mutation({
      createCrispResponseWaits: {
        __args: {
          data: rows.map(({ id, data }) => ({ id, ...data })),
          upsert: true,
        },
        id: true,
      },
    });
  }

  for (const ids of chunk(plan.deletes, RECORD_WRITE_BATCH_SIZE)) {
    await client.mutation({
      deleteCrispResponseWaits: {
        __args: { filter: { id: { in: ids } } },
        id: true,
      },
    });
  }
};

const syncBatch = async ({
  client,
  batch,
  members,
  settings,
}: {
  client: ApiClient;
  batch: CrispSyncBatch;
  members: ShiftMemberRow[];
  settings: ShiftSettings;
}) => {
  const conversations = await listConversations([
    ...batch.firstMessageAtByConversation.keys(),
  ]);
  const starts = [...batch.firstMessageAtByConversation].flatMap(
    ([conversationId, from]) =>
      conversations.has(conversationId) ? [{ conversationId, from }] : [],
  );

  if (starts.length === 0) {
    return { conversations: 0, created: 0, updated: 0, deleted: 0 };
  }

  const waitsByConversation = await listReplayableWaits(client, starts);
  const windows = starts.map(({ conversationId, from }) => ({
    conversation: conversations.get(conversationId) as CrispConversationRow,
    ...pickReplayWindow({
      waits: waitsByConversation.get(conversationId) ?? [],
      firstNewMessageAt: from,
    }),
  }));
  const messagesByConversation = await listReplayMessages(
    windows.map(({ conversation, replayFrom }) => ({
      conversationId: conversation.id,
      from: replayFrom,
    })),
  );
  const compute = (
    { conversation, openWait }: (typeof windows)[number],
    shiftsAt: (instant: string) => CrispShiftRow[],
  ): WaitDraft[] =>
    computeResponseWaits({
      conversation: {
        crispConversationId: conversation.id,
        sessionId: conversation.sessionId,
        websiteId: conversation.websiteId,
        appName: conversation.appName,
        shopDomain: conversation.shopDomain,
      },
      messages: messagesByConversation.get(conversation.id) ?? [],
      openWait,
      shiftsAt: (instant) => findActiveShiftsAt(shiftsAt(instant), instant),
      members,
      // Crisp's conversation payload names the assignee by user id only, and
      // members are matched by Crisp display name, so a two-CS shift counts
      // for both.
      assignedOperatorName: null,
      settings,
    }).upserts;

  // Attribution never changes where waits open, so a first pass names the
  // instants whose shifts are needed.
  const shifts = await listShiftsCovering(
    client,
    windows.flatMap((window) =>
      compute(window, () => []).map((draft) => draft.customerMessageAt),
    ),
  );
  const plan: WaitWritePlan = { creates: [], updates: [], deletes: [] };

  for (const window of windows) {
    const conversationPlan = planWaitWrites({
      drafts: compute(window, () => shifts),
      existing: window.existing,
    });

    plan.creates.push(...conversationPlan.creates);
    plan.updates.push(...conversationPlan.updates);
    plan.deletes.push(...conversationPlan.deletes);
  }

  await writeWaitPlan(client, plan);

  return {
    conversations: windows.length,
    created: plan.creates.length,
    updated: plan.updates.length,
    deleted: plan.deletes.length,
  };
};

const writeSyncState = async (
  client: ApiClient,
  settingId: string | null,
  data: {
    crispCursorAt: string | null;
    crispCursorId: string | null;
    crispSyncedAt: string;
  },
): Promise<string> => {
  if (settingId === null) {
    const { createShiftSetting } = (await client.mutation({
      createShiftSetting: {
        __args: { data: { name: SHIFT_SETTING_NAME, ...data } },
        id: true,
      },
    })) as { createShiftSetting: { id: string } };

    return createShiftSetting.id;
  }

  await client.mutation({
    updateShiftSetting: { __args: { id: settingId, data }, id: true },
  });

  return settingId;
};

// Reads crispMessage rows created after the cursor (late webhook deliveries
// and outage catch-up included, edge 16) and replays the touched conversations
// batch by batch: waits, then the Shopify review emails, then the cursor. A run
// that fails resumes after its last saved batch; one that hits the batch cap
// leaves the rest to the next run. Rerunning over the same messages writes
// nothing new.
export const runCrispWaitSync = async (
  client: ApiClient,
  now: Date,
): Promise<CrispWaitSyncSummary> => {
  const settingRow = await fetchShiftSettingRow(client);
  const settings = mergeShiftSettings(settingRow);
  const previousCursor: CrispSyncCursor = {
    at: settingRow?.crispCursorAt ?? null,
    id: settingRow?.crispCursorId ?? null,
  };
  const { messages, lateMessages, next, isCapped } = await readNewCrispMessages(
    { cursor: previousCursor, now },
  );
  const batches = planCrispSyncBatches({
    messages,
    lateMessages,
    previousCursor,
    finalCursor: next,
    horizon:
      now.getTime() - CRISP_SYNC_REPLAY_HORIZON_DAYS * MILLISECONDS_PER_DAY,
    batchSize: CRISP_SYNC_CONVERSATION_BATCH_SIZE,
  });
  const runBatches = batches.slice(0, CRISP_SYNC_BATCHES_PER_RUN);
  const needsMembers = runBatches.some(
    (batch) => batch.firstMessageAtByConversation.size > 0,
  );
  const members = needsMembers ? await listShiftMembers(client) : [];
  const summary: CrispWaitSyncSummary = {
    messages: messages.length,
    lateMessages: lateMessages.length,
    isCapped: isCapped || batches.length > runBatches.length,
    conversations: 0,
    created: 0,
    updated: 0,
    deleted: 0,
    cursorAt: previousCursor.at,
    cursorId: previousCursor.id,
    syncedAt: now.toISOString(),
    reviews: { reviews: 0, created: 0, updated: 0, removed: 0, notified: 0 },
    reviewError: null,
  };
  let settingId = settingRow?.id ?? null;

  for (const batch of runBatches) {
    const counts = await syncBatch({ client, batch, members, settings });

    summary.conversations += counts.conversations;
    summary.created += counts.created;
    summary.updated += counts.updated;
    summary.deleted += counts.deleted;

    // Waits feed the timesheet and reviews do not: a failed review write must
    // not hold the cursor. "Đồng bộ ngay" recovers the reviews it skipped.
    try {
      const reviews = await syncAppReviews({
        client,
        messages: batch.messages,
        now,
      });

      summary.reviews = {
        reviews: summary.reviews.reviews + reviews.reviews,
        created: summary.reviews.created + reviews.created,
        updated: summary.reviews.updated + reviews.updated,
        removed: summary.reviews.removed + reviews.removed,
        notified: summary.reviews.notified + reviews.notified,
      };
    } catch (error) {
      summary.reviewError = readErrorMessage(error);
    }

    settingId = await writeSyncState(client, settingId, {
      crispCursorAt: batch.cursor.at,
      crispCursorId: batch.cursor.id,
      crispSyncedAt: summary.syncedAt,
    });
    summary.cursorAt = batch.cursor.at;
    summary.cursorId = batch.cursor.id;
  }

  return summary;
};
