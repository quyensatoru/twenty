import { describe, expect, it } from 'vitest';

import { SHIFT_SETTING_DEFAULTS } from '../../constants/shift-setting-defaults';
import {
  computeResponseWaits,
  findActiveShiftsAt,
  readWaitLevelByNow,
  type ShiftForAttribution,
  type WaitMessage,
} from '../compute-response-waits.util';
import { planWaitAlerts } from '../plan-wait-alerts.util';

const CONVERSATION = {
  crispConversationId: 'conversation-1',
  sessionId: 'session_1',
  websiteId: 'website-1',
  appName: 'MIDA',
  shopDomain: 'blue-kettle.myshopify.com',
};

const at = (dayAndTime: string): string =>
  new Date(`2026-12-08T${dayAndTime}:00+07:00`).toISOString();

const SHIFTS: ShiftForAttribution[] = [
  {
    id: 'shift-chieu',
    memberId: 'cs-chieu',
    status: 'IN_PROGRESS',
    startsAt: at('14:00'),
    endsAt: at('19:00'),
  },
  {
    id: 'shift-toi',
    memberId: 'cs-toi',
    status: 'IN_PROGRESS',
    startsAt: at('19:00'),
    endsAt: new Date('2026-12-09T00:00:00+07:00').toISOString(),
  },
];

const MEMBERS = [
  { memberId: 'cs-chieu', crispName: 'Lan Anh' },
  { memberId: 'cs-toi', crispName: 'Minh' },
  { memberId: 'cs-other', crispName: 'Hoa' },
];

const customer = (
  time: string,
  text = 'The heatmap is empty',
): WaitMessage => ({
  sender: 'USER',
  messageType: 'text',
  text,
  content: null,
  isAutomated: false,
  sentAt: at(time),
});

const operator = (
  time: string,
  overrides: Partial<WaitMessage> = {},
): WaitMessage => ({
  sender: 'OPERATOR',
  messageType: 'text',
  text: 'Let me check',
  content: null,
  isAutomated: false,
  sentAt: at(time),
  ...overrides,
});

const compute = (
  messages: WaitMessage[],
  {
    shifts = SHIFTS,
    assignedOperatorName = null,
    openWait = null,
  }: {
    shifts?: ShiftForAttribution[];
    assignedOperatorName?: string | null;
    openWait?: { id: string; customerMessageAt: string } | null;
  } = {},
) =>
  computeResponseWaits({
    conversation: CONVERSATION,
    messages,
    openWait,
    shiftsAt: (instant) => findActiveShiftsAt(shifts, instant),
    members: MEMBERS,
    assignedOperatorName,
    settings: SHIFT_SETTING_DEFAULTS,
  }).upserts;

const REVIEW_EMAIL = `**[MIDA Replay, Heatmap & Insight] Review by Blue Kettle published**

New review from Blue Kettle:

blue-kettle.myshopify.com
( https://blue-kettle.myshopify.com )

★★★★★
5 stars out of 5

Reply to review
( https://apps.shopify.com/partner/reviews/2452669 )`;

describe('computeResponseWaits', () => {
  it('opens no wait for a Shopify review email', () => {
    expect(compute([customer('14:20', REVIEW_EMAIL)])).toEqual([]);
  });

  it('counts a reply after 4 minutes as OK for the Chiều CS (AC-19)', () => {
    expect(compute([customer('14:20'), operator('14:24')])).toEqual([
      {
        ...CONVERSATION,
        id: null,
        name: 'MIDA · blue-kettle.myshopify.com · 14:20 08/12',
        customerMessageAt: at('14:20'),
        endedAt: at('14:24'),
        endedBy: 'REPLY',
        waitMinutes: 4,
        level: 'OK',
        memberIds: ['cs-chieu'],
        shiftIds: ['shift-chieu'],
        isOutsideShift: false,
      },
    ]);
  });

  it('counts a reply after 11 minutes as SLOW (AC-20)', () => {
    expect(compute([customer('14:20'), operator('14:31')])).toMatchObject([
      { waitMinutes: 11, level: 'SLOW' },
    ]);
  });

  it('alerts at 23:34 and counts a 23:55 reply as VERY_SLOW (AC-21)', () => {
    const [pending] = compute([customer('23:14')]);

    expect(pending).toMatchObject({
      level: 'PENDING',
      endedAt: null,
      waitMinutes: null,
      memberIds: ['cs-toi'],
    });

    const wait = {
      ...pending,
      id: 'wait-1',
      alertSentAt: null,
      ignoredAt: null,
    };
    const settings = SHIFT_SETTING_DEFAULTS;

    expect(
      planWaitAlerts({ waits: [wait], now: new Date(at('23:33')), settings }),
    ).toEqual([]);
    expect(
      planWaitAlerts({ waits: [wait], now: new Date(at('23:34')), settings }),
    ).toEqual([{ waitId: 'wait-1', dedupeKey: 'crisp-wait-alert:wait-1' }]);

    expect(
      compute([customer('23:14'), operator('23:55')], {
        openWait: { id: 'wait-1', customerMessageAt: at('23:14') },
      }),
    ).toMatchObject([
      {
        id: 'wait-1',
        waitMinutes: 41,
        level: 'VERY_SLOW',
        memberIds: ['cs-toi'],
      },
    ]);
  });

  it('keeps the wait on the on-shift CS when another CS replies (AC-22)', () => {
    expect(
      compute([customer('14:20'), operator('14:22', { text: 'Hi, Hoa here' })]),
    ).toMatchObject([{ memberIds: ['cs-chieu'], shiftIds: ['shift-chieu'] }]);
  });

  it('opens one wait for several customer messages before a reply', () => {
    expect(
      compute([
        customer('14:20'),
        customer('14:21'),
        customer('14:23'),
        operator('14:30'),
      ]),
    ).toMatchObject([{ customerMessageAt: at('14:20'), waitMinutes: 10 }]);
  });

  it('does not end the wait on an internal note or an automated message', () => {
    expect(
      compute([
        customer('14:20'),
        operator('14:21', { messageType: 'note', text: 'checking logs' }),
        operator('14:22', { isAutomated: true, text: 'We reply soon' }),
        operator('14:40'),
      ]),
    ).toMatchObject([{ endedAt: at('14:40'), waitMinutes: 20, level: 'SLOW' }]);
  });

  it('ends the wait as CLOSED on state:resolved, levelled by the time waited', () => {
    expect(
      compute([
        customer('14:20'),
        operator('15:10', {
          messageType: 'event',
          text: 'state:resolved',
          content: { namespace: 'state:resolved' },
        }),
      ]),
    ).toMatchObject([
      { endedBy: 'CLOSED', level: 'VERY_SLOW', waitMinutes: 50 },
    ]);
  });

  it('keeps a quick resolve OK', () => {
    expect(
      compute([
        customer('14:20'),
        operator('14:23', {
          messageType: 'event',
          text: 'state:resolved',
        }),
      ]),
    ).toMatchObject([{ endedBy: 'CLOSED', level: 'OK' }]);
  });

  it('marks a wait with nobody on shift as outside shift', () => {
    expect(compute([customer('08:00'), operator('08:10')])).toMatchObject([
      { isOutsideShift: true, memberIds: [], shiftIds: [], level: 'SLOW' },
    ]);
  });

  it('opens a new wait when the customer writes again after a reply', () => {
    expect(
      compute([customer('14:20'), operator('14:22'), customer('14:50')]),
    ).toMatchObject([
      { customerMessageAt: at('14:20'), level: 'OK' },
      { customerMessageAt: at('14:50'), level: 'PENDING' },
    ]);
  });

  it('never attributes to a cancelled, open or legacy row', () => {
    const shifts: ShiftForAttribution[] = [
      { ...SHIFTS[0], status: 'CANCELLED' },
      { ...SHIFTS[0], id: 'open', memberId: null, status: 'OPEN' },
      { ...SHIFTS[0], id: 'legacy', startsAt: null, endsAt: null },
    ];

    expect(compute([customer('14:20')], { shifts })).toMatchObject([
      { isOutsideShift: true },
    ]);
  });

  it('gives a two-CS shift to the assigned operator, else to both', () => {
    const shifts: ShiftForAttribution[] = [
      SHIFTS[0],
      { ...SHIFTS[0], id: 'shift-chieu-2', memberId: 'cs-other' },
    ];

    expect(
      compute([customer('14:20')], { shifts, assignedOperatorName: ' hoa ' }),
    ).toMatchObject([{ memberIds: ['cs-other'], shiftIds: ['shift-chieu-2'] }]);
    expect(compute([customer('14:20')], { shifts })).toMatchObject([
      {
        memberIds: ['cs-chieu', 'cs-other'],
        shiftIds: ['shift-chieu', 'shift-chieu-2'],
      },
    ]);
  });

  it('ignores messages before the open wait it continues', () => {
    expect(
      compute([operator('14:10'), operator('14:30')], {
        openWait: { id: 'wait-1', customerMessageAt: at('14:20') },
      }),
    ).toMatchObject([{ id: 'wait-1', endedAt: at('14:30'), waitMinutes: 10 }]);
  });

  it('decides the level on exact time, not the truncated minutes', () => {
    const replyAfter = (minutes: number, seconds: number) =>
      compute([
        customer('14:20'),
        {
          ...operator('14:20'),
          sentAt: new Date(
            Date.parse(at('14:20')) + (minutes * 60 + seconds) * 1000,
          ).toISOString(),
        },
      ])[0];

    expect(replyAfter(5, 0)).toMatchObject({ waitMinutes: 5, level: 'OK' });
    expect(replyAfter(5, 1)).toMatchObject({ waitMinutes: 5, level: 'SLOW' });
    expect(replyAfter(20, 0)).toMatchObject({ waitMinutes: 20, level: 'SLOW' });
    expect(replyAfter(20, 40)).toMatchObject({
      waitMinutes: 20,
      level: 'VERY_SLOW',
    });
  });
});

describe('readWaitLevelByNow', () => {
  const pending: {
    level: string;
    endedAt: string | null;
    customerMessageAt: string;
  } = {
    level: 'PENDING',
    endedAt: null,
    customerMessageAt: at('14:00'),
  };
  const levelAt = (time: string, wait = pending) =>
    readWaitLevelByNow(wait, new Date(at(time)), SHIFT_SETTING_DEFAULTS).level;

  it('keeps a young unanswered wait pending', () => {
    expect(levelAt('14:05')).toBe('PENDING');
  });

  it('counts an unanswered wait at the level its age reached', () => {
    expect(levelAt('14:06')).toBe('SLOW');
    expect(levelAt('14:21')).toBe('VERY_SLOW');
  });

  it('leaves an ended wait at its stored level', () => {
    expect(
      levelAt('16:00', { ...pending, level: 'OK', endedAt: at('14:01') }),
    ).toBe('OK');
  });
});
