import { describe, expect, it } from 'vitest';

import { computeMonthlyTimesheet } from '../compute-monthly-timesheet.util';
import { buildShift } from './attendance-fixtures';
import {
  buildLateCancelledShift,
  buildWait,
  buildWorkedShift,
  HOLIDAY_DATE,
  TIMESHEET_MEMBER_ID,
  TIMESHEET_MONTH,
} from './timesheet-fixtures';

const holiday = (date: string, multiplier: number) => ({
  kind: 'SPECIFIC',
  month: null,
  day: null,
  date,
  multiplier,
});

const HOLIDAY_15_DATE = '2026-11-05';

const compute = ({
  shifts = [],
  waits = [],
  memberId = TIMESHEET_MEMBER_ID,
  holidays = [holiday(HOLIDAY_DATE, 2)],
}: {
  shifts?: ReturnType<typeof buildShift>[];
  waits?: ReturnType<typeof buildWait>[];
  memberId?: string;
  holidays?: ReturnType<typeof holiday>[];
} = {}) =>
  computeMonthlyTimesheet({
    month: TIMESHEET_MONTH,
    memberId,
    shifts,
    waits,
    holidays,
  });

const WEEKDAY_DATES = [
  '2026-11-02',
  '2026-11-03',
  '2026-11-04',
  '2026-11-05',
  '2026-11-06',
  '2026-11-09',
];

describe('computeMonthlyTimesheet hours', () => {
  it('AC-25: 126h on weekdays and 5h on the x2 holiday convert to 136h', () => {
    const weekdayShifts = Array.from({ length: 18 }, (_unused, index) =>
      buildWorkedShift({
        date: WEEKDAY_DATES[index % WEEKDAY_DATES.length],
        hours: 7,
      }),
    );
    const holidayShift = buildWorkedShift({
      date: HOLIDAY_DATE,
      hours: 5,
    });

    const values = compute({ shifts: [...weekdayShifts, holidayShift] });

    expect(values.regularMinutes).toBe(126 * 60);
    expect(values.holiday2Minutes).toBe(5 * 60);
    expect(values.holiday15Minutes).toBe(0);
    expect(values.convertedMinutes).toBe(136 * 60);
    expect(values.shiftCount).toBe(19);
  });

  it('AC-25: a holiday added after the row was written still pays x2', () => {
    const weekdayShifts = Array.from({ length: 18 }, (_unused, index) =>
      buildWorkedShift({
        date: WEEKDAY_DATES[index % WEEKDAY_DATES.length],
        hours: 7,
      }),
    );
    const stampedBeforeHoliday = buildWorkedShift({
      date: HOLIDAY_DATE,
      hours: 5,
      rateMultiplier: null,
    });

    expect(
      compute({ shifts: [...weekdayShifts, stampedBeforeHoliday] })
        .convertedMinutes,
    ).toBe(136 * 60);
  });

  it('pays a row stamped x2 at the normal rate once the holiday is switched off', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({ date: HOLIDAY_DATE, hours: 5, rateMultiplier: 2 }),
      ],
      holidays: [],
    });

    expect(values.holiday2Minutes).toBe(0);
    expect(values.convertedMinutes).toBe(300);
  });

  it('puts a x1.5 segment in its own bucket and converts it at 1.5', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({ hours: 4 }),
        buildWorkedShift({ date: HOLIDAY_15_DATE, hours: 4 }),
      ],
      holidays: [holiday(HOLIDAY_15_DATE, 1.5)],
    });

    expect(values.regularMinutes).toBe(240);
    expect(values.holiday15Minutes).toBe(240);
    expect(values.convertedMinutes).toBe(240 + 360);
  });

  it('pays a day without a holiday at the normal rate', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({ hours: 2 }),
        buildWorkedShift({ date: '2026-11-04', hours: 3 }),
      ],
    });

    expect(values.regularMinutes).toBe(300);
    expect(values.holiday15Minutes).toBe(0);
    expect(values.holiday2Minutes).toBe(0);
  });

  it('rounds a converted half minute to a whole minute', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({
          date: HOLIDAY_15_DATE,
          hours: 1,
          workingMinutes: 45,
        }),
      ],
      holidays: [holiday(HOLIDAY_15_DATE, 1.5)],
    });

    // 45 x 1.5 = 67.5
    expect(values.convertedMinutes).toBe(68);
  });

  it('pays only completed segments: in progress, upcoming, absent and auto-closed add no minutes', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({ hours: 5 }),
        buildWorkedShift({
          date: '2026-11-04',
          status: 'IN_PROGRESS',
          workingMinutes: null,
        }),
        buildWorkedShift({
          date: '2026-11-05',
          status: 'UPCOMING',
          workingMinutes: null,
        }),
        buildWorkedShift({
          date: '2026-11-06',
          status: 'ABSENT',
          workingMinutes: 0,
        }),
        buildWorkedShift({
          date: '2026-11-09',
          status: 'AUTO_CLOSED',
          workingMinutes: 0,
        }),
      ],
    });

    expect(values.regularMinutes).toBe(300);
    expect(values.convertedMinutes).toBe(300);
    expect(values.shiftCount).toBe(1);
  });

  it('counts a completed segment with no stored minutes as zero', () => {
    const values = compute({
      shifts: [buildWorkedShift({ workingMinutes: null })],
    });

    expect(values.regularMinutes).toBe(0);
    expect(values.shiftCount).toBe(1);
  });

  it('returns zeros for a member with no segments', () => {
    expect(compute()).toEqual({
      shiftCount: 0,
      regularMinutes: 0,
      holiday15Minutes: 0,
      holiday2Minutes: 0,
      convertedMinutes: 0,
      lateCount: 0,
      lateMinutes: 0,
      missedPunchCount: 0,
      lateCancelCount: 0,
      lateCancelMinutes: 0,
      slowReplyCount: 0,
      verySlowReplyCount: 0,
    });
  });
});

describe('computeMonthlyTimesheet scope', () => {
  it("ignores other members' segments", () => {
    const values = compute({
      shifts: [
        buildWorkedShift({ hours: 5 }),
        buildWorkedShift({
          date: '2026-11-04',
          hours: 8,
          memberId: 'member-2',
        }),
        buildWorkedShift({ date: '2026-11-05', hours: 8, memberId: null }),
      ],
    });

    expect(values.regularMinutes).toBe(300);
  });

  it('keeps only segments that start inside the ICT month', () => {
    // 00:00 ICT on the 1st is 17:00Z of the day before.
    const firstOfNovember = buildWorkedShift({
      date: '2026-11-01',
      hours: 1,
      startsAt: '2026-10-31T17:00:00.000Z',
      endsAt: '2026-10-31T18:00:00.000Z',
    });
    const lastOfNovember = buildWorkedShift({
      date: '2026-11-30',
      hours: 2,
      startsAt: '2026-11-30T15:00:00.000Z',
      endsAt: '2026-11-30T17:00:00.000Z',
    });
    const firstOfDecember = buildWorkedShift({
      date: '2026-12-01',
      hours: 4,
      startsAt: '2026-11-30T17:00:00.000Z',
      endsAt: '2026-11-30T21:00:00.000Z',
    });
    const lastOfOctober = buildWorkedShift({
      date: '2026-10-31',
      hours: 8,
      startsAt: '2026-10-31T16:59:00.000Z',
      endsAt: '2026-10-31T18:00:00.000Z',
    });

    const values = compute({
      shifts: [firstOfNovember, lastOfNovember, firstOfDecember, lastOfOctober],
    });

    expect(values.shiftCount).toBe(2);
    expect(values.regularMinutes).toBe(180);
  });

  it('drops legacy rows that have no start instant', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({ startsAt: null, endsAt: null, hours: 8 }),
        buildWorkedShift({ hours: 1 }),
      ],
    });

    expect(values.shiftCount).toBe(1);
    expect(values.regularMinutes).toBe(60);
  });
});

describe('computeMonthlyTimesheet late check-ins and missed punches', () => {
  it('counts late check-ins and sums their minutes without touching worked minutes', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({ hours: 5, checkInLateMinutes: 11 }),
        buildWorkedShift({
          date: '2026-11-04',
          hours: 5,
          checkInLateMinutes: 6,
        }),
        buildWorkedShift({ date: '2026-11-05', hours: 5 }),
      ],
    });

    expect(values.lateCount).toBe(2);
    expect(values.lateMinutes).toBe(17);
    expect(values.regularMinutes).toBe(900);
  });

  it('counts a late check-in on a segment the tick later auto-closed', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({
          status: 'AUTO_CLOSED',
          workingMinutes: 0,
          checkInLateMinutes: 9,
        }),
      ],
    });

    expect(values.lateCount).toBe(1);
    expect(values.lateMinutes).toBe(9);
  });

  it('does not count lateness on a cancelled segment', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({
          status: 'CANCELLED',
          workingMinutes: null,
          checkInLateMinutes: 30,
        }),
      ],
    });

    expect(values.lateCount).toBe(0);
    expect(values.lateMinutes).toBe(0);
  });

  it('counts absent and auto-closed segments as a missed punch', () => {
    const values = compute({
      shifts: [
        buildWorkedShift({ status: 'ABSENT', workingMinutes: 0 }),
        buildWorkedShift({
          date: '2026-11-04',
          status: 'AUTO_CLOSED',
          workingMinutes: 0,
        }),
        buildWorkedShift({ date: '2026-11-05' }),
        buildWorkedShift({
          date: '2026-11-06',
          status: 'IN_PROGRESS',
          workingMinutes: null,
        }),
        buildWorkedShift({
          date: '2026-11-09',
          status: 'CANCELLED',
          workingMinutes: null,
        }),
      ],
    });

    expect(values.missedPunchCount).toBe(2);
  });
});

describe('computeMonthlyTimesheet late cancels', () => {
  it('AC-26: one late-cancelled 4h segment counts once, is not paid and takes nothing from other hours', () => {
    const values = compute({
      shifts: [
        buildLateCancelledShift({ hours: 4 }),
        buildWorkedShift({ date: '2026-11-04', hours: 5 }),
        buildWorkedShift({ date: '2026-11-05', hours: 5 }),
      ],
    });

    expect(values.lateCancelCount).toBe(1);
    expect(values.lateCancelMinutes).toBe(240);
    expect(values.regularMinutes).toBe(600);
    expect(values.convertedMinutes).toBe(600);
    expect(values.shiftCount).toBe(2);
  });

  it('does not count a cancel made with enough notice', () => {
    const values = compute({
      shifts: [buildLateCancelledShift({ isLateCancel: false })],
    });

    expect(values.lateCancelCount).toBe(0);
    expect(values.lateCancelMinutes).toBe(0);
  });

  it('counts a late shrink once: the lost hours are the saved window minus the kept one, the kept hours are paid', () => {
    const shrunk = buildWorkedShift({
      date: '2026-11-07',
      hours: 2,
      startTime: '00:00',
      endTime: '02:00',
      isLateCancel: true,
      previousStartTime: '00:00',
      previousEndTime: '04:00',
    });

    const values = compute({ shifts: [shrunk] });

    expect(values.lateCancelCount).toBe(1);
    expect(values.lateCancelMinutes).toBe(120);
    expect(values.regularMinutes).toBe(120);
    expect(values.shiftCount).toBe(1);
  });

  it('counts a late shrink that was then fully cancelled as the whole saved window', () => {
    const cancelledAfterShrink = buildLateCancelledShift({
      date: '2026-11-07',
      hours: 2,
      startTime: '00:00',
      endTime: '02:00',
      previousStartTime: '00:00',
      previousEndTime: '04:00',
    });

    const values = compute({ shifts: [cancelledAfterShrink] });

    expect(values.lateCancelCount).toBe(1);
    expect(values.lateCancelMinutes).toBe(240);
  });

  it('counts only the shrink of a late-shrunk row later split by a takeover', () => {
    const splitAfterShrink = {
      ...buildLateCancelledShift({
        date: '2026-11-07',
        hours: 2,
        startTime: '00:00',
        endTime: '02:00',
        previousStartTime: '00:00',
        previousEndTime: '04:00',
      }),
      cancelledViaRequest: true,
    };

    const values = compute({ shifts: [splitAfterShrink] });

    expect(values.lateCancelCount).toBe(1);
    expect(values.lateCancelMinutes).toBe(120);
  });

  it('reads a saved window that ends at 24:00', () => {
    const cancelled = buildLateCancelledShift({
      hours: 1,
      previousStartTime: '19:00',
      previousEndTime: '24:00',
    });

    expect(compute({ shifts: [cancelled] }).lateCancelMinutes).toBe(300);
  });

  it('falls back to the own window when only half of the saved window is set', () => {
    const cancelled = buildLateCancelledShift({
      hours: 3,
      previousStartTime: '09:00',
      previousEndTime: null,
    });

    expect(compute({ shifts: [cancelled] }).lateCancelMinutes).toBe(180);
  });

  it('adds up several late cancels', () => {
    const values = compute({
      shifts: [
        buildLateCancelledShift({ date: '2026-11-10', hours: 4 }),
        buildLateCancelledShift({ date: '2026-11-11', hours: 3 }),
      ],
    });

    expect(values.lateCancelCount).toBe(2);
    expect(values.lateCancelMinutes).toBe(420);
  });

  it('never reports negative lost minutes', () => {
    const grown = buildWorkedShift({
      hours: 5,
      isLateCancel: true,
      previousStartTime: '09:00',
      previousEndTime: '11:00',
    });

    expect(compute({ shifts: [grown] }).lateCancelMinutes).toBe(0);
  });
});

describe('computeMonthlyTimesheet Crisp waits', () => {
  it('counts slow and very slow waits of the member by level', () => {
    const values = compute({
      waits: [
        buildWait({ id: 'a', level: 'SLOW' }),
        buildWait({ id: 'b', level: 'SLOW' }),
        buildWait({ id: 'c', level: 'VERY_SLOW', waitMinutes: 41 }),
        buildWait({ id: 'd', level: 'OK', waitMinutes: 4 }),
        buildWait({ id: 'e', level: 'PENDING', waitMinutes: null }),
      ],
    });

    expect(values.slowReplyCount).toBe(2);
    expect(values.verySlowReplyCount).toBe(1);
  });

  it('AC-23: an ignored wait is not counted', () => {
    const values = compute({
      waits: [
        buildWait({ id: 'kept', level: 'SLOW' }),
        buildWait({
          id: 'ignored',
          level: 'VERY_SLOW',
          ignoredById: 'manager-1',
          ignoreReason: 'Customer asked to wait',
          ignoredAt: '2026-11-13T02:00:00.000Z',
        }),
        buildWait({
          id: 'ignored-by-stamp-only',
          level: 'SLOW',
          ignoredAt: '2026-11-13T02:00:00.000Z',
        }),
      ],
    });

    expect(values.slowReplyCount).toBe(1);
    expect(values.verySlowReplyCount).toBe(0);
  });

  it('does not count a wait outside every shift or one that belongs to another member', () => {
    const values = compute({
      waits: [
        buildWait({ id: 'outside', isOutsideShift: true, memberIds: [] }),
        buildWait({ id: 'other', memberIds: ['member-2'] }),
        buildWait({ id: 'none', memberIds: null }),
      ],
    });

    expect(values.slowReplyCount).toBe(0);
  });

  it('counts a wait shared by several members for each of them', () => {
    const wait = buildWait({ memberIds: ['member-1', 'member-2'] });

    expect(compute({ waits: [wait] }).slowReplyCount).toBe(1);
    expect(
      compute({ waits: [wait], memberId: 'member-2' }).slowReplyCount,
    ).toBe(1);
  });

  it('keeps only waits whose customer message falls in the ICT month', () => {
    const values = compute({
      waits: [
        buildWait({ id: 'in', customerMessageAt: '2026-10-31T17:00:00.000Z' }),
        buildWait({
          id: 'next',
          customerMessageAt: '2026-11-30T17:00:00.000Z',
        }),
        buildWait({
          id: 'before',
          customerMessageAt: '2026-10-31T16:59:00.000Z',
        }),
        buildWait({ id: 'unset', customerMessageAt: null }),
      ],
    });

    expect(values.slowReplyCount).toBe(1);
  });
});
