import { describe, expect, it } from 'vitest';

import { type CrispMessageRow } from '../../../types/crisp-message-row';
import { planCrispSyncBatches } from '../plan-crisp-sync-batches.util';

const BASE = Date.parse('2026-12-08T07:00:00.000Z');
const iso = (milliseconds: number) => new Date(milliseconds).toISOString();

const message = (
  index: number,
  createdAtOffset: number,
  conversationId = `conversation-${index}`,
): CrispMessageRow => ({
  id: `m${String(index).padStart(3, '0')}`,
  conversationId,
  sender: 'USER',
  messageType: 'text',
  text: 'Help',
  content: null,
  isAutomated: false,
  sentAt: iso(BASE + createdAtOffset),
  createdAt: iso(BASE + createdAtOffset),
});

const plan = (
  messages: CrispMessageRow[],
  lateMessages: CrispMessageRow[] = [],
) =>
  planCrispSyncBatches({
    messages,
    lateMessages,
    previousCursor: { at: iso(BASE - 1), id: null },
    finalCursor: { at: 'final', id: null },
    horizon: 0,
    batchSize: 2,
  });

describe('planCrispSyncBatches', () => {
  it('ends each batch on its last message millisecond, the last on the read cursor', () => {
    const batches = plan([0, 1, 2, 3, 4].map((index) => message(index, index)));

    expect(
      batches.map((batch) => [...batch.firstMessageAtByConversation.keys()]),
    ).toEqual([
      ['conversation-0', 'conversation-1'],
      ['conversation-2', 'conversation-3'],
      ['conversation-4'],
    ]);
    expect(batches.map((batch) => batch.cursor)).toEqual([
      { at: iso(BASE + 1), id: null },
      { at: iso(BASE + 3), id: null },
      { at: 'final', id: null },
    ]);
  });

  it('never ends a batch inside one millisecond, which the cursor cannot split', () => {
    const batches = plan([message(0, 0), message(1, 1), message(2, 1)]);

    expect(batches).toHaveLength(1);
    expect(batches[0].firstMessageAtByConversation.size).toBe(3);
  });

  it('keeps a later message of a conversation in the batch that opened it', () => {
    const batches = plan([
      message(0, 0),
      message(1, 1),
      message(2, 2),
      message(3, 3, 'conversation-0'),
    ]);

    expect(batches[0].messages.map((row) => row.id)).toEqual(['m000', 'm001']);
    expect(batches[1].messages.map((row) => row.id)).toEqual(['m002', 'm003']);
    expect([...batches[1].firstMessageAtByConversation.keys()]).toEqual([
      'conversation-2',
    ]);
  });

  it('puts late messages in the first batch, which keeps the previous cursor', () => {
    const batches = plan(
      [message(5, 5), message(6, 6)],
      [message(1, -10), message(2, -9)],
    );

    expect(batches[0].cursor).toEqual({ at: iso(BASE - 1), id: null });
    expect([...batches[0].firstMessageAtByConversation.keys()]).toEqual([
      'conversation-1',
      'conversation-2',
    ]);
    expect(batches).toHaveLength(2);
  });
});
