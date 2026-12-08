import { describe, expect, it } from 'vitest';

import { type WaitDraft } from '../compute-response-waits.util';
import {
  pickReplayWindow,
  planWaitWrites,
  type StoredWait,
} from '../plan-wait-writes.util';

const at = (time: string): string =>
  new Date(`2026-12-08T${time}:00+07:00`).toISOString();

const stored = (overrides: Partial<StoredWait>): StoredWait => ({
  id: 'wait-1',
  name: 'MIDA · session_1 · 14:20 08/12',
  crispConversationId: 'conversation-1',
  sessionId: 'session_1',
  websiteId: 'website-1',
  appName: 'MIDA',
  shopDomain: null,
  customerMessageAt: at('14:20'),
  endedAt: at('14:24'),
  endedBy: 'REPLY',
  waitMinutes: 4,
  level: 'OK',
  memberIds: null,
  shiftIds: null,
  isOutsideShift: true,
  ignoredAt: null,
  ...overrides,
});

const draftOf = (wait: StoredWait): WaitDraft => ({
  id: null,
  name: wait.name ?? '',
  crispConversationId: wait.crispConversationId ?? '',
  sessionId: wait.sessionId,
  websiteId: wait.websiteId,
  appName: wait.appName,
  shopDomain: wait.shopDomain,
  customerMessageAt: wait.customerMessageAt ?? '',
  endedAt: wait.endedAt,
  endedBy: wait.endedBy as WaitDraft['endedBy'],
  waitMinutes: wait.waitMinutes,
  level: wait.level as WaitDraft['level'],
  memberIds: wait.memberIds ?? [],
  shiftIds: wait.shiftIds ?? [],
  isOutsideShift: wait.isOutsideShift,
});

describe('planWaitWrites', () => {
  it('matches a draft to the stored wait of the same moment and writes nothing', () => {
    const wait = stored({});

    expect(
      planWaitWrites({ drafts: [draftOf(wait)], existing: [wait] }),
    ).toEqual({ creates: [], updates: [], deletes: [] });
  });

  it('updates only the columns that changed', () => {
    const wait = stored({});

    expect(
      planWaitWrites({
        drafts: [{ ...draftOf(wait), waitMinutes: 11, level: 'SLOW' }],
        existing: [wait],
      }).updates,
    ).toEqual([{ id: 'wait-1', data: { waitMinutes: 11, level: 'SLOW' } }]);
  });

  it('names a wait that was stored without one', () => {
    const wait = stored({ name: null });

    expect(
      planWaitWrites({
        drafts: [{ ...draftOf(wait), name: 'MIDA · session_1 · 14:20 08/12' }],
        existing: [wait],
      }).updates,
    ).toEqual([
      { id: 'wait-1', data: { name: 'MIDA · session_1 · 14:20 08/12' } },
    ]);
  });

  it('removes a stale wait unless a manager excluded it', () => {
    expect(
      planWaitWrites({
        drafts: [],
        existing: [
          stored({ id: 'stale' }),
          stored({ id: 'excluded', ignoredAt: at('15:00') }),
        ],
      }).deletes,
    ).toEqual(['stale']);
  });
});

describe('pickReplayWindow', () => {
  it('continues the wait still open at the first new message', () => {
    const open = stored({ endedAt: null, level: 'PENDING' });
    const later = stored({ id: 'wait-2', customerMessageAt: at('15:00') });

    expect(
      pickReplayWindow({
        waits: [open, later],
        firstNewMessageAt: at('14:30'),
      }),
    ).toEqual({
      openWait: { id: 'wait-1', customerMessageAt: at('14:20') },
      replayFrom: at('14:20'),
      existing: [open, later],
    });
  });

  it('starts at the first new message when no wait spans it', () => {
    const ended = stored({});

    expect(
      pickReplayWindow({ waits: [ended], firstNewMessageAt: at('14:30') }),
    ).toEqual({ openWait: null, replayFrom: at('14:30'), existing: [] });
  });
});
