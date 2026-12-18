import { describe, expect, it } from 'vitest';

import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import {
  listOpenConversations,
  summarizeShiftCrisp,
} from '../summarize-my-shift-crisp.util';

const at = (time: string): string =>
  new Date(`2026-12-03T${time}:00+07:00`).toISOString();

const SHIFT = { id: 'shift-chieu', date: '2026-12-03', templateName: 'Chiều' };

const wait = (
  overrides: Partial<CrispResponseWaitRow>,
): CrispResponseWaitRow => ({
  id: 'wait',
  name: null,
  crispConversationId: 'conversation-1',
  sessionId: 'session_1',
  websiteId: 'website-1',
  appName: 'MIDA',
  shopDomain: 'lumen-home.myshopify.com',
  customerMessageAt: at('14:20'),
  endedAt: at('14:24'),
  endedBy: 'REPLY',
  waitMinutes: 4,
  level: 'OK',
  memberIds: ['huong'],
  shiftIds: ['shift-chieu'],
  isOutsideShift: false,
  alertSentAt: null,
  ignoredById: null,
  ignoreReason: null,
  ignoredAt: null,
  ...overrides,
});

const pending = (
  id: string,
  conversationId: string,
  time: string,
  shopDomain: string,
): CrispResponseWaitRow =>
  wait({
    id,
    crispConversationId: conversationId,
    sessionId: `session_${conversationId}`,
    shopDomain,
    customerMessageAt: at(time),
    endedAt: null,
    endedBy: null,
    waitMinutes: null,
    level: 'PENDING',
  });

describe('summarizeShiftCrisp', () => {
  it('counts the waits of the shift by level and lists who still waits (spec 7.3)', () => {
    const summary = summarizeShiftCrisp({
      shift: SHIFT,
      isCurrent: true,
      waits: [
        wait({ id: 'ok' }),
        // AC-20: 14:20 -> 14:31, 11 minutes.
        wait({ id: 'slow', level: 'SLOW', waitMinutes: 11 }),
        wait({ id: 'very-slow', level: 'VERY_SLOW', waitMinutes: 41 }),
        pending(
          'waiting',
          'conversation-2',
          '18:51',
          'greenline-bikes.myshopify.com',
        ),
        wait({ id: 'ignored', level: 'SLOW', ignoredAt: at('15:00') }),
        wait({ id: 'other-shift', shiftIds: ['shift-toi'] }),
      ],
    });

    expect(summary).toMatchObject({
      shiftId: 'shift-chieu',
      isCurrent: true,
      customerMessageCount: 4,
      slowCount: 1,
      verySlowCount: 1,
      waiting: [
        {
          id: 'waiting',
          shopDomain: 'greenline-bikes.myshopify.com',
          crispUrl:
            'https://chat.insight-snap.app/bss/open?website=website-1&session=session_conversation-2',
        },
      ],
    });
  });
});

describe('listOpenConversations', () => {
  const open = (lastMessageExcerpt: string | null = null) => ({
    status: 'UNRESOLVED',
    lastMessageExcerpt,
  });

  it('lists each conversation of the shift Crisp still has open, noted when a note follows', () => {
    const conversations = listOpenConversations({
      shiftId: 'shift-chieu',
      waits: [
        pending('lumen-1', 'lumen', '15:10', 'lumen-home.myshopify.com'),
        pending('lumen-2', 'lumen', '16:40', 'lumen-home.myshopify.com'),
        pending('bloom', 'bloom', '17:05', 'bloom-basket.myshopify.com'),
        pending(
          'greenline',
          'greenline',
          '18:30',
          'greenline-bikes.myshopify.com',
        ),
        wait({ id: 'answered', crispConversationId: 'answered' }),
        wait({
          id: 'slow-answered',
          crispConversationId: 'slow',
          level: 'SLOW',
          customerMessageAt: at('15:00'),
        }),
        wait({ id: 'resolved', crispConversationId: 'resolved' }),
        wait({
          id: 'ignored',
          crispConversationId: 'ignored',
          ignoredAt: at('15:30'),
        }),
        pending('toi', 'toi', '18:40', 'other.myshopify.com'),
      ].map((row) =>
        row.id === 'toi' ? { ...row, shiftIds: ['shift-toi'] } : row,
      ),
      notes: [
        { conversationId: 'lumen', sentAt: at('18:55') },
        { conversationId: 'bloom', sentAt: at('17:06') },
        { conversationId: 'answered', sentAt: at('14:30') },
        // Written before the customer's message: it does not cover it.
        { conversationId: 'greenline', sentAt: at('18:00') },
      ],
      conversationById: new Map([
        ['lumen', open()],
        ['bloom', { status: 'PENDING', lastMessageExcerpt: null }],
        ['greenline', open('Hỏi về gói Pro')],
        ['answered', open()],
        ['slow', open()],
        ['resolved', { status: 'RESOLVED', lastMessageExcerpt: null }],
        ['ignored', open()],
        ['toi', open()],
      ]),
    });

    expect(
      conversations.map((conversation) => [
        conversation.waitId,
        conversation.isAwaitingReply,
        conversation.isNoted,
        conversation.excerpt,
      ]),
    ).toEqual([
      ['answered', false, true, null],
      ['slow-answered', false, false, null],
      ['lumen-1', true, true, null],
      ['bloom', true, true, null],
      ['greenline', true, false, 'Hỏi về gói Pro'],
    ]);
  });

  it('skips a conversation the route could not read', () => {
    expect(
      listOpenConversations({
        shiftId: 'shift-chieu',
        waits: [wait({ id: 'answered', crispConversationId: 'answered' })],
        notes: [],
        conversationById: new Map(),
      }),
    ).toEqual([]);
  });
});
