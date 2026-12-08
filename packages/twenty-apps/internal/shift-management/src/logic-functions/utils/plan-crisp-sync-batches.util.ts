import { type CrispMessageRow } from '../../types/crisp-message-row';
import { type CrispSyncCursor } from './read-new-crisp-messages.util';

export type CrispSyncBatch = {
  // Earliest new message per conversation: where its replay starts.
  firstMessageAtByConversation: Map<string, string>;
  // The messages the batch covers, for the review step.
  messages: CrispMessageRow[];
  // Saved once the batch is written; the next run resumes from it.
  cursor: CrispSyncCursor;
};

const readMoment = (row: CrispMessageRow): number => Date.parse(row.createdAt);

const createBatch = (cursor: CrispSyncCursor): CrispSyncBatch => ({
  firstMessageAtByConversation: new Map(),
  messages: [],
  cursor,
});

// Splits a run's messages into batches of at most `batchSize` conversations,
// in cursor order. A batch ends only between two createdAt milliseconds: the
// read orders a millisecond by microsecond, not id, so a cursor inside one
// could skip a row. Late messages go to the first batch and move no cursor.
export const planCrispSyncBatches = ({
  messages,
  lateMessages,
  previousCursor,
  finalCursor,
  horizon,
  batchSize,
}: {
  messages: CrispMessageRow[];
  lateMessages: CrispMessageRow[];
  previousCursor: CrispSyncCursor;
  finalCursor: CrispSyncCursor;
  horizon: number;
  batchSize: number;
}): CrispSyncBatch[] => {
  const batches: CrispSyncBatch[] = [];
  const batchByConversation = new Map<string, CrispSyncBatch>();
  let current = createBatch(previousCursor);

  const isReplayable = (
    message: CrispMessageRow,
  ): message is CrispMessageRow & {
    conversationId: string;
    sentAt: string;
  } =>
    message.conversationId !== null &&
    message.sentAt !== null &&
    Date.parse(message.sentAt) >= horizon;

  const touch = (message: CrispMessageRow) => {
    if (!isReplayable(message)) {
      return;
    }

    const owner = batchByConversation.get(message.conversationId) ?? current;
    const known = owner.firstMessageAtByConversation.get(
      message.conversationId,
    );

    batchByConversation.set(message.conversationId, owner);

    if (known === undefined || Date.parse(message.sentAt) < Date.parse(known)) {
      owner.firstMessageAtByConversation.set(
        message.conversationId,
        message.sentAt,
      );
    }
  };

  for (const message of lateMessages) {
    touch(message);
    current.messages.push(message);
  }

  let previous: CrispMessageRow | undefined;

  for (const message of messages) {
    const opensConversation =
      isReplayable(message) && !batchByConversation.has(message.conversationId);
    const isFull = current.firstMessageAtByConversation.size >= batchSize;
    const canEndHere =
      previous === undefined || readMoment(previous) !== readMoment(message);

    if (opensConversation && isFull && canEndHere) {
      current.cursor =
        previous === undefined
          ? current.cursor
          : { at: new Date(readMoment(previous)).toISOString(), id: null };
      batches.push(current);
      current = createBatch(current.cursor);
    }

    touch(message);
    current.messages.push(message);
    previous = message;
  }

  current.cursor = finalCursor;
  batches.push(current);

  return batches;
};
