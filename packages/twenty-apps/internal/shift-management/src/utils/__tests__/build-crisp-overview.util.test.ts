import { describe, expect, it } from 'vitest';

import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { type CrispShiftRow } from '../../types/crisp-shift-row';
import { buildCrispOverview } from '../build-crisp-overview.util';

const at = (time: string, day = '08'): string =>
  new Date(`2026-12-${day}T${time}:00+07:00`).toISOString();

const WEEK_DAYS = [
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
];

const shift = (overrides: Partial<CrispShiftRow>): CrispShiftRow => ({
  id: 'shift-chieu',
  date: '2026-12-08',
  memberId: 'cs-chieu',
  status: 'COMPLETED',
  templateName: 'Chiều',
  templateCode: 'TC-TT-C',
  startTime: '14:00',
  endTime: '19:00',
  startsAt: at('14:00'),
  endsAt: at('19:00'),
  ...overrides,
});

const wait = (
  overrides: Partial<CrispResponseWaitRow>,
): CrispResponseWaitRow => ({
  id: 'wait',
  name: null,
  crispConversationId: 'conversation-1',
  sessionId: 'session_1',
  websiteId: 'website-1',
  appName: 'MIDA',
  shopDomain: 'blue-kettle.myshopify.com',
  customerMessageAt: at('14:20'),
  endedAt: at('14:24'),
  endedBy: 'REPLY',
  waitMinutes: 4,
  level: 'OK',
  memberIds: ['cs-chieu'],
  shiftIds: ['shift-chieu'],
  isOutsideShift: false,
  alertSentAt: null,
  ignoredById: null,
  ignoreReason: null,
  ignoredAt: null,
  ...overrides,
});

const SHIFTS = [
  shift({}),
  shift({ id: 'cancelled', memberId: 'cs-other', status: 'CANCELLED' }),
];

const build = (
  waits: CrispResponseWaitRow[],
  waitingNow: CrispResponseWaitRow[] = [],
  { days = WEEK_DAYS, shifts = SHIFTS } = {},
) =>
  buildCrispOverview({
    days,
    includeShiftGrid: days === WEEK_DAYS,
    waits,
    waitingNow,
    shifts,
    memberNameById: new Map([['cs-chieu', 'Lan Anh']]),
    now: new Date(at('15:00')),
  });

const buildGrid = (waits: CrispResponseWaitRow[]) => {
  const { shiftGrid } = build(waits);

  if (shiftGrid === null) {
    throw new Error('A week request has a grid');
  }

  return shiftGrid;
};

describe('buildCrispOverview', () => {
  const waits = [
    wait({ id: 'ok-1' }),
    wait({ id: 'ok-2', waitMinutes: 2 }),
    wait({ id: 'slow', waitMinutes: 11, level: 'SLOW' }),
    wait({ id: 'very-slow', waitMinutes: 41, level: 'VERY_SLOW' }),
    wait({
      id: 'ignored',
      waitMinutes: 30,
      level: 'VERY_SLOW',
      ignoredAt: at('16:00'),
    }),
    wait({
      id: 'outside',
      isOutsideShift: true,
      memberIds: [],
      shiftIds: [],
      customerMessageAt: at('08:00', '09'),
    }),
  ];

  it('fills the cards from in-shift waits a manager did not exclude', () => {
    expect(build(waits).cards).toEqual({
      customerMessageCount: 4,
      answeredCount: 4,
      medianWaitMinutes: 7.5,
      withinSlowPercent: 50,
      slowCount: 1,
      slowPercent: 25,
      verySlowCount: 1,
      verySlowShiftCount: 1,
      pendingCount: 0,
      outsideShiftCount: 1,
      ignoredCount: 1,
    });
  });

  it('gives each CS their shifts and waits, skipping cancelled rows', () => {
    expect(build(waits).members).toEqual([
      expect.objectContaining({
        memberId: 'cs-chieu',
        name: 'Lan Anh',
        shiftCount: 1,
        waitCount: 4,
        okCount: 2,
        slowCount: 1,
        verySlowCount: 1,
      }),
    ]);
  });

  it('colours a shift cell red on a very slow reply, and lists outside-shift waits per day', () => {
    const shiftGrid = buildGrid(waits);

    expect(shiftGrid.slots).toHaveLength(1);
    expect(shiftGrid.slots[0].cells[1]).toMatchObject({
      date: '2026-12-08',
      waitCount: 4,
      tone: 'RED',
    });
    expect(shiftGrid.slots[0].cells[0]).toMatchObject({
      waitCount: 0,
      tone: 'NORMAL',
    });
    expect(shiftGrid.outsideShift[2]).toMatchObject({
      date: '2026-12-09',
      waitCount: 1,
    });
  });

  it('colours a cell orange past 10% slow replies', () => {
    const cell = buildGrid([
      wait({ id: 'ok' }),
      wait({ id: 'slow', level: 'SLOW' }),
    ]).slots[0].cells[1];

    expect(cell.tone).toBe('ORANGE');
  });

  it('lists very slow waits without the excluded one, and who is waiting now', () => {
    const overview = build(waits, [
      wait({
        id: 'waiting',
        endedAt: null,
        endedBy: null,
        waitMinutes: null,
        level: 'PENDING',
        customerMessageAt: at('14:48'),
      }),
    ]);

    expect(overview.verySlowWaits.map((view) => view.id)).toEqual([
      'very-slow',
    ]);
    expect(overview.verySlowWaits[0]).toMatchObject({
      members: [{ memberId: 'cs-chieu', name: 'Lan Anh' }],
      shifts: [{ id: 'shift-chieu', templateName: 'Chiều' }],
      crispUrl:
        'https://chat.insight-snap.app/bss/open?website=website-1&session=session_1',
    });
    expect(overview.outsideShiftWaits.map((view) => view.id)).toEqual([
      'outside',
    ]);
    expect(overview.waiting).toMatchObject([
      { id: 'waiting', waitedMinutes: 12 },
    ]);
  });

  it('shows no waiting line for a wait outside every shift', () => {
    const overview = build(waits, [
      wait({
        id: 'outside-waiting',
        endedAt: null,
        endedBy: null,
        waitMinutes: null,
        level: 'PENDING',
        isOutsideShift: true,
        memberIds: [],
        shiftIds: [],
        customerMessageAt: at('14:48'),
      }),
    ]);

    expect(overview.waiting).toEqual([]);
  });

  it('counts a reply over 5 minutes as outside "within 5" by its level, not its minutes', () => {
    expect(
      build([
        wait({ id: 'five-fifty-nine', waitMinutes: 5, level: 'SLOW' }),
        wait({ id: 'ok' }),
      ]).cards.withinSlowPercent,
    ).toBe(50);
  });

  it('summarizes a month without the per-shift grid', () => {
    const monthDays = Array.from(
      { length: 31 },
      (_unused, index) => `2026-12-${String(index + 1).padStart(2, '0')}`,
    );
    const overview = build(
      [
        wait({ id: 'week-2', level: 'SLOW', waitMinutes: 9 }),
        wait({
          id: 'week-4',
          customerMessageAt: at('14:20', '22'),
          shiftIds: ['shift-chieu-22'],
        }),
      ],
      [],
      {
        days: monthDays,
        shifts: [
          ...SHIFTS,
          shift({ id: 'shift-chieu-22', date: '2026-12-22' }),
        ],
      },
    );

    expect(overview.shiftGrid).toBeNull();
    expect(overview.cards).toMatchObject({
      customerMessageCount: 2,
      slowCount: 1,
    });
    expect(overview.members).toEqual([
      expect.objectContaining({
        memberId: 'cs-chieu',
        shiftCount: 2,
        waitCount: 2,
      }),
    ]);
  });
});
