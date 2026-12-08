import { describe, expect, it } from 'vitest';

import { type ShiftRow } from '../../types/shift-row';
import {
  buildMyShiftHistory,
  isMyShiftCardStale,
  listMyUpcomingShifts,
  pickCrispShift,
  readMyShiftClock,
  readMyShiftPhase,
  readMyWeekBar,
  selectMyShift,
  summarizeMyWeek,
} from '../my-shift-state.util';
import { computeShiftInstants } from '../shift-instant.util';
import { validateCheckIn } from '../validate-attendance-action.util';
import { buildShift, SETTINGS } from './attendance-fixtures';

// Design CaCuaToi: Thursday 03/12/2026, Chiều 14:00–19:00 (TC-TT-C), week 49.
const THURSDAY = '2026-12-03';
const WEEK_START = '2026-11-30';

const at = (time: string, date: string = THURSDAY): Date =>
  new Date(`${date}T${time}:00+07:00`);

const iso = (time: string, date: string = THURSDAY): string =>
  at(time, date).toISOString();

const chieu = (overrides: Partial<ShiftRow> = {}): ShiftRow => {
  const date = overrides.date ?? THURSDAY;
  const startTime = overrides.startTime ?? '14:00';
  const endTime = overrides.endTime ?? '19:00';

  return buildShift({
    id: `chieu-${date}`,
    date,
    templateCode: 'TC-TT-C',
    templateName: 'Chiều',
    startTime,
    endTime,
    ...computeShiftInstants({ date, startTime, endTime }),
    memberId: 'huong',
    ...overrides,
  });
};

const completed = (date: string, checkIn: string, checkOut: string) =>
  chieu({
    date,
    status: 'COMPLETED',
    checkInAt: iso(checkIn, date),
    checkOutAt: iso(checkOut, date),
    workingMinutes: 300,
  });

describe('readMyShiftPhase', () => {
  const shift = chieu() as ShiftRow & { startsAt: string; endsAt: string };

  it('counts down before the start', () => {
    expect(readMyShiftPhase(shift, at('13:52').getTime(), SETTINGS)).toBe(
      'BEFORE',
    );
  });

  it('is late once the start passed without a check-in, up to the end', () => {
    expect(readMyShiftPhase(shift, at('14:08').getTime(), SETTINGS)).toBe(
      'LATE',
    );
    expect(readMyShiftPhase(shift, at('19:00').getTime(), SETTINGS)).toBe(
      'LATE',
    );
    expect(readMyShiftPhase(shift, at('19:01').getTime(), SETTINGS)).toBeNull();
  });

  it('is in progress after a check-in, and due for check-out after the end', () => {
    const checkedIn = {
      ...shift,
      status: 'IN_PROGRESS',
      checkInAt: iso('14:11'),
    };

    expect(readMyShiftPhase(checkedIn, at('14:12').getTime(), SETTINGS)).toBe(
      'IN_PROGRESS',
    );
    expect(readMyShiftPhase(checkedIn, at('19:05').getTime(), SETTINGS)).toBe(
      'CHECK_OUT_DUE',
    );
  });

  it('is done after a check-out and gone once the tick closed it', () => {
    expect(
      readMyShiftPhase(
        completed(THURSDAY, '14:11', '19:01') as typeof shift,
        0,
        SETTINGS,
      ),
    ).toBe('DONE');
    expect(
      readMyShiftPhase(
        { ...shift, status: 'AUTO_CLOSED', checkInAt: iso('14:11') },
        at('20:01').getTime(),
        SETTINGS,
      ),
    ).toBeNull();
  });
});

describe('selectMyShift', () => {
  const friday = chieu({ id: 'friday', date: '2026-12-04' });

  it('shows the next shift with its check-in opening 15 minutes before', () => {
    const card = selectMyShift({
      rows: [friday, chieu()],
      now: at('13:52'),
      settings: SETTINGS,
    });

    expect(card).toMatchObject({
      shiftId: `chieu-${THURSDAY}`,
      phase: 'BEFORE',
      scheduledMinutes: 300,
      checkInOpensAt: iso('13:45'),
      fullPayCheckOutAt: iso('18:50'),
      autoClosesAt: iso('20:00'),
    });
  });

  it('prefers the shift being worked over a later late one', () => {
    const working = chieu({
      status: 'IN_PROGRESS',
      checkInAt: iso('14:11'),
    });
    const toi = chieu({
      id: 'toi',
      templateName: 'Tối',
      startTime: '19:00',
      endTime: '24:00',
    });

    expect(
      selectMyShift({
        rows: [toi, working],
        now: at('19:05'),
        settings: SETTINGS,
      }),
    ).toMatchObject({ shiftId: working.id, phase: 'CHECK_OUT_DUE' });
  });

  it("keeps today's finished shift until the next check-in opens", () => {
    const done = completed(THURSDAY, '14:11', '19:01');

    expect(
      selectMyShift({
        rows: [done, friday],
        now: at('19:30'),
        settings: SETTINGS,
      }),
    ).toMatchObject({ shiftId: done.id, phase: 'DONE', workingMinutes: 300 });
    expect(
      selectMyShift({
        rows: [done, friday],
        now: at('13:46', '2026-12-04'),
        settings: SETTINGS,
      }),
    ).toMatchObject({ shiftId: 'friday', phase: 'BEFORE' });
  });

  it('shows a shift the tick just auto-closed, not an older finished one', () => {
    const olderDone = completed(THURSDAY, '05:00', '09:00');
    const autoClosed = chieu({
      id: 'auto-closed',
      status: 'AUTO_CLOSED',
      checkInAt: iso('14:02'),
      autoClosedAt: iso('20:00'),
      workingMinutes: 0,
    });

    expect(
      selectMyShift({
        rows: [olderDone, autoClosed, friday],
        now: at('20:05'),
        settings: SETTINGS,
      }),
    ).toMatchObject({
      shiftId: 'auto-closed',
      phase: 'AUTO_CLOSED',
      autoClosedAt: iso('20:00'),
    });
    expect(
      selectMyShift({
        rows: [olderDone, autoClosed, friday],
        now: at('13:46', '2026-12-04'),
        settings: SETTINGS,
      }),
    ).toMatchObject({ shiftId: 'friday', phase: 'BEFORE' });
  });

  it('ignores cancelled and open rows, and returns null with nothing ahead', () => {
    expect(
      selectMyShift({
        rows: [chieu({ status: 'CANCELLED' }), chieu({ memberId: null })],
        now: at('13:52'),
        settings: SETTINGS,
      }),
    ).toBeNull();
  });
});

describe('readMyShiftClock', () => {
  const card = selectMyShift({
    rows: [chieu()],
    now: at('13:52'),
    settings: SETTINGS,
  });

  it('counts the seconds to the start and opens the check-in at 13:45', () => {
    if (card === null) throw new Error('no card');

    expect(
      readMyShiftClock(card, at('13:52').getTime(), SETTINGS),
    ).toMatchObject({
      phase: 'BEFORE',
      secondsToStart: 480,
      canCheckIn: true,
    });
    expect(
      readMyShiftClock(card, at('13:44').getTime(), SETTINGS).canCheckIn,
    ).toBe(false);
  });

  it('turns late as the clock passes the start (Bạn đang muộn 8 phút)', () => {
    if (card === null) throw new Error('no card');

    expect(
      readMyShiftClock(card, at('14:08').getTime(), SETTINGS),
    ).toMatchObject({
      phase: 'LATE',
      lateMinutes: 8,
    });
  });

  it('measures time on duty, time left and the bar of a late check-in', () => {
    if (card === null) throw new Error('no card');

    const clock = readMyShiftClock(
      { ...card, status: 'IN_PROGRESS', checkInAt: iso('14:11') },
      at('14:12').getTime(),
      SETTINGS,
    );

    expect(clock).toMatchObject({
      phase: 'IN_PROGRESS',
      onDutyMinutes: 1,
      remainingMinutes: 288,
      checkInPercent: 3.7,
      nowPercent: 4,
    });
  });
});

describe('check-in window parity with validateCheckIn', () => {
  const shift = chieu();
  const card = selectMyShift({
    rows: [shift],
    now: at('13:00'),
    settings: SETTINGS,
  });
  const opensAt =
    at('14:00').getTime() - SETTINGS.checkInOpensBeforeMinutes * 60_000;
  const endsAt = at('19:00').getTime();

  it.each([
    ['opens-at -1s', opensAt - 1000, false],
    ['opens-at', opensAt, true],
    ['endsAt', endsAt, true],
    ['endsAt +1s', endsAt + 1000, false],
  ])('agrees at %s', (_label, nowMilliseconds, canCheckIn) => {
    if (card === null) throw new Error('no card');

    const validated = validateCheckIn({
      shift,
      settings: SETTINGS,
      now: new Date(nowMilliseconds),
    }).ok;
    const clock = readMyShiftClock(card, nowMilliseconds, SETTINGS);
    const phase = readMyShiftPhase(card, nowMilliseconds, SETTINGS);

    expect(validated).toBe(canCheckIn);
    expect(clock.canCheckIn).toBe(canCheckIn);
    expect(phase === 'BEFORE' || phase === 'LATE').toBe(
      nowMilliseconds <= endsAt,
    );
  });
});

describe('isMyShiftCardStale', () => {
  const checkedIn = selectMyShift({
    rows: [chieu({ status: 'IN_PROGRESS', checkInAt: iso('14:11') })],
    now: at('19:05'),
    settings: SETTINGS,
  });
  const before = selectMyShift({
    rows: [chieu()],
    now: at('13:52'),
    settings: SETTINGS,
  });

  it('reloads once the tick has had a minute to auto-close at 20:00', () => {
    if (checkedIn === null) throw new Error('no card');

    expect(isMyShiftCardStale(checkedIn, at('20:00').getTime(), SETTINGS)).toBe(
      false,
    );
    expect(isMyShiftCardStale(checkedIn, at('20:02').getTime(), SETTINGS)).toBe(
      true,
    );
  });

  it('reloads when the check-in window ran out without a check-in', () => {
    if (before === null) throw new Error('no card');

    expect(isMyShiftCardStale(before, at('18:59').getTime(), SETTINGS)).toBe(
      false,
    );
    expect(isMyShiftCardStale(before, at('19:01').getTime(), SETTINGS)).toBe(
      true,
    );
  });
});

describe('summarizeMyWeek and readMyWeekBar', () => {
  it('adds worked minutes of finished rows and registered minutes without OT', () => {
    const week = summarizeMyWeek({
      rows: [
        completed('2026-11-30', '14:00', '19:00'),
        completed('2026-12-01', '13:59', '19:02'),
        completed('2026-12-02', '14:01', '19:00'),
        chieu(),
        chieu({
          id: 'sat',
          date: '2026-12-05',
          startTime: '12:00',
          endTime: '16:00',
        }),
        chieu({
          id: 'ot',
          date: '2026-12-05',
          source: 'OT',
          startTime: '21:00',
          endTime: '24:00',
        }),
        {
          ...completed('2026-12-01', '20:00', '20:20'),
          id: 'ot-done',
          source: 'OT',
          workingMinutes: 20,
        },
        chieu({ id: 'cancel', date: '2026-12-04', status: 'CANCELLED' }),
        chieu({ id: 'next-week', date: '2026-12-07' }),
      ],
      weekStart: WEEK_START,
      minWeeklyHours: 29,
    });

    expect(week).toEqual({
      weekStart: WEEK_START,
      workedMinutes: 900,
      otWorkedMinutes: 20,
      registeredMinutes: 1440,
      minWeeklyMinutes: 1740,
    });
  });

  it('scales the bar to the largest figure so the 29h mark always fits', () => {
    expect(
      readMyWeekBar({
        weekStart: WEEK_START,
        workedMinutes: 900,
        otWorkedMinutes: 0,
        registeredMinutes: 1980,
        minWeeklyMinutes: 1740,
      }),
    ).toEqual({
      workedPercent: 45.5,
      registeredPercent: 100,
      markPercent: 87.9,
    });
  });
});

describe('listMyUpcomingShifts and buildMyShiftHistory', () => {
  const rows = [
    completed('2026-11-30', '14:00', '19:00'),
    chieu({
      date: '2026-12-01',
      status: 'COMPLETED',
      checkInAt: iso('14:09', '2026-12-01'),
      checkOutAt: iso('19:00', '2026-12-01'),
      checkInLateMinutes: 9,
    }),
    chieu({
      date: '2026-12-02',
      status: 'AUTO_CLOSED',
      checkInAt: iso('14:00', '2026-12-02'),
    }),
    chieu(),
    chieu({ date: '2026-12-04' }),
    chieu({ date: '2026-12-05', startTime: '12:00', endTime: '16:00' }),
    chieu({ date: '2026-12-06', status: 'CANCELLED' }),
  ];

  it('lists the coming shifts after the card one, soonest first', () => {
    expect(
      listMyUpcomingShifts({
        rows,
        now: at('13:52'),
        excludeShiftId: `chieu-${THURSDAY}`,
        limit: 5,
      }),
    ).toEqual([
      expect.objectContaining({ date: '2026-12-04', minutes: 300 }),
      expect.objectContaining({ date: '2026-12-05', minutes: 240 }),
    ]);
  });

  it('lists settled shifts newest first with their attendance outcome', () => {
    expect(
      buildMyShiftHistory({
        rows,
        now: at('13:52'),
        excludeShiftId: null,
        limit: 5,
      }).map((item) => [item.date, item.kind, item.lateMinutes]),
    ).toEqual([
      ['2026-12-02', 'FORGOT_CHECK_OUT', null],
      ['2026-12-01', 'LATE', 9],
      ['2026-11-30', 'ON_TIME', null],
    ]);
  });
});

describe('pickCrispShift', () => {
  it("uses the card's shift once it started, else the last started one", () => {
    const yesterday = completed('2026-12-02', '14:00', '19:00');
    const today = chieu();
    const beforeCard = selectMyShift({
      rows: [yesterday, today],
      now: at('13:52'),
      settings: SETTINGS,
    });
    const lateCard = selectMyShift({
      rows: [yesterday, today],
      now: at('14:08'),
      settings: SETTINGS,
    });

    expect(
      pickCrispShift({
        rows: [yesterday, today],
        card: beforeCard,
        now: at('13:52'),
      }),
    ).toMatchObject({ row: { id: yesterday.id }, isCurrent: false });
    expect(
      pickCrispShift({
        rows: [yesterday, today],
        card: lateCard,
        now: at('14:08'),
      }),
    ).toMatchObject({ row: { id: today.id }, isCurrent: true });
  });
});
