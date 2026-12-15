import { describe, expect, it } from 'vitest';

import {
  type ScheduleEmptySlot,
  type ScheduleItem,
} from '../../../../../types/schedule-overview';
import {
  buildMemberHoursBars,
  buildMonthWeeks,
  countMissingSeats,
  filterScheduleItems,
  findItemEmptySlot,
  formatDayMonthTime,
  readLeadTime,
  readScheduleItemTone,
} from '../schedule-view.util';

const item = (overrides: Partial<ScheduleItem>): ScheduleItem => ({
  key: 'item',
  state: 'UPCOMING',
  shiftId: 'shift-1',
  memberId: 'huong',
  memberName: 'Hương ND',
  minutes: 300,
  startTime: '14:00',
  endTime: '19:00',
  isPartial: false,
  checkInAt: null,
  checkOutAt: null,
  lateMinutes: null,
  missingCount: 0,
  cancelTrail: null,
  source: 'FIXED',
  ...overrides,
});

describe('readScheduleItemTone', () => {
  it.each([
    ['ON_TIME', 'ok'],
    ['LATE', 'late'],
    ['FORGOT_CHECK_OUT', 'miss'],
    ['NOT_CHECKED_IN', 'miss'],
    ['ON_DUTY', 'live'],
    ['UPCOMING', 'plan'],
    ['EMPTY', 'empty'],
    ['OPEN', 'empty'],
    ['OPTIONAL', 'optional'],
  ] as const)('draws %s as %s', (state, tone) => {
    expect(readScheduleItemTone(state)).toBe(tone);
  });
});

describe('filterScheduleItems', () => {
  it('keeps only the picked member, and every item without a filter', () => {
    const items = [
      item({ key: 'a' }),
      item({ key: 'b', memberId: 'vy' }),
      item({ key: 'c', state: 'EMPTY', memberId: null }),
    ];

    expect(filterScheduleItems(items, null)).toHaveLength(3);
    expect(
      filterScheduleItems(items, 'vy').map((candidate) => candidate.key),
    ).toEqual(['b']);
  });
});

describe('time labels', () => {
  it('reads an instant as ICT day and time', () => {
    expect(formatDayMonthTime('2026-12-03T06:40:00Z')).toBe('03/12 13:40');
  });

  it('gives the lead time of a cancel in days and hours (AC-10)', () => {
    expect(
      readLeadTime('2026-12-03T06:40:00Z', '2026-12-05T13:00:00Z'),
    ).toEqual({ days: 2, hours: 54 });
    expect(readLeadTime('2026-12-05T14:00:00Z', '2026-12-05T13:00:00Z')).toBe(
      null,
    );
    expect(readLeadTime('2026-12-05T14:00:00Z', null)).toBe(null);
  });
});

describe('buildMemberHoursBars', () => {
  it('fills the bar at 45h with the mark at 29h, and says how much is missing', () => {
    const bars = buildMemberHoursBars({
      memberHours: [
        { memberId: 'linh', memberName: 'Linh LT1', minutes: 43 * 60 },
        { memberId: 'huyen', memberName: 'Huyền NN1', minutes: 28 * 60 },
      ],
      minWeeklyHours: 29,
    });

    expect(bars).toMatchObject({
      markPercent: 64,
      minimumMinutes: 29 * 60,
      fullMinutes: 45 * 60,
    });
    expect(
      bars.rows.map((row) => [row.memberId, row.percent, row.missingMinutes]),
    ).toEqual([
      ['linh', 96, 0],
      ['huyen', 62, 60],
    ]);
  });

  it('stretches the scale when someone works past it', () => {
    const bars = buildMemberHoursBars({
      memberHours: [{ memberId: 'linh', memberName: null, minutes: 60 * 60 }],
      minWeeklyHours: 29,
    });

    expect(bars.fullMinutes).toBe(60 * 60);
    expect(bars.rows[0].percent).toBe(100);
  });
});

describe('month helpers', () => {
  it('lays the month out in Monday-first weeks', () => {
    const weeks = buildMonthWeeks('2026-12', [
      {
        date: '2026-12-03',
        requiredSlots: 4,
        filledSlots: 3,
        items: [],
      },
    ]);

    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toBe(null);
    expect(weeks[0][3]).toMatchObject({ date: '2026-12-03', filledSlots: 3 });
    expect(weeks[0][4]).toBe(null);
  });

  it('counts every missing seat of the open slots', () => {
    expect(
      countMissingSeats([
        { missingCount: 2 },
        { missingCount: 1 },
      ] as Parameters<typeof countMissingSeats>[0]),
    ).toBe(3);
  });
});

describe('findItemEmptySlot', () => {
  const slot = (overrides: Partial<ScheduleEmptySlot>): ScheduleEmptySlot => ({
    key: 'template-morning|2026-12-16|slot',
    shiftTemplateId: 'template-morning',
    date: '2026-12-16',
    templateName: 'Sáng',
    templateCode: 'SAE-TT-TR',
    startTime: '09:00',
    endTime: '14:00',
    missingCount: 1,
    openShiftId: null,
    isCancelled: false,
    ...overrides,
  });
  const wholeSeat = slot({});
  const openPiece = slot({
    key: 'shift-open|09:00',
    openShiftId: 'shift-open',
  });
  const find = (overrides: Partial<ScheduleItem>) =>
    findItemEmptySlot({
      item: item({
        memberId: null,
        memberName: null,
        startTime: '09:00',
        endTime: '14:00',
        ...overrides,
      }),
      shiftTemplateId: 'template-morning',
      date: '2026-12-16',
      emptySlots: [wholeSeat, openPiece],
    });

  it('maps an Empty seat to the whole-seat slot', () => {
    expect(find({ state: 'EMPTY', shiftId: null })).toBe(wholeSeat);
  });

  it('maps an Open row to its own open piece', () => {
    expect(find({ state: 'OPEN', shiftId: 'shift-open' })).toBe(openPiece);
  });

  it('maps a freed piece to the open piece of its row', () => {
    expect(
      find({ state: 'EMPTY', shiftId: null, key: 'shift-open|freed|09:00' }),
    ).toBe(openPiece);
  });

  it('gives no slot for a held, optional or started cell', () => {
    expect(find({ state: 'UPCOMING' })).toBeNull();
    expect(find({ state: 'OPTIONAL', shiftId: null })).toBeNull();
    expect(
      findItemEmptySlot({
        item: item({ state: 'EMPTY', shiftId: null }),
        shiftTemplateId: 'template-morning',
        date: '2026-12-15',
        emptySlots: [wholeSeat],
      }),
    ).toBeNull();
  });
});
