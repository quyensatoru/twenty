import { describe, expect, it } from 'vitest';

import { type MyShiftHistoryItem } from '../../../../../types/my-shift-overview';
import { type MyShiftClock } from '../../../../../utils/my-shift-state.util';
import {
  formatCompactWindow,
  formatCountdown,
  formatHoursMinutes,
  pickAttendanceFixShiftId,
  readCheckOutShiftId,
  readMidTime,
  readStoreLabel,
  readTickIntervalMs,
} from '../my-shift-view.util';

const clock = (overrides: Partial<MyShiftClock>): MyShiftClock => ({
  phase: 'BEFORE',
  secondsToStart: 480,
  canCheckIn: true,
  lateMinutes: 0,
  onDutyMinutes: 0,
  remainingMinutes: 300,
  checkInPercent: 0,
  nowPercent: 0,
  ...overrides,
});

describe('formatCountdown', () => {
  it('shows minutes and seconds under an hour, as "08:00" at 13:52', () => {
    expect(formatCountdown(480)).toBe('08:00');
    expect(formatCountdown(59)).toBe('00:59');
  });

  it('adds the hours from an hour out', () => {
    expect(formatCountdown(5 * 3600 + 8 * 60)).toBe('5:08:00');
  });
});

describe('formatHoursMinutes', () => {
  it('reads one minute on duty as 0:01', () => {
    expect(formatHoursMinutes(1)).toBe('0:01');
    expect(formatHoursMinutes(288)).toBe('4:48');
  });
});

describe('readTickIntervalMs', () => {
  it('ticks every second for a countdown under a day', () => {
    expect(readTickIntervalMs(clock({}))).toBe(1000);
  });

  it('ticks by the quarter minute a day out, late or on duty', () => {
    expect(readTickIntervalMs(clock({ secondsToStart: 90_000 }))).toBe(15_000);
    expect(readTickIntervalMs(clock({ phase: 'LATE' }))).toBe(15_000);
    expect(readTickIntervalMs(clock({ phase: 'CHECK_OUT_DUE' }))).toBe(15_000);
  });

  it('stops once the shift is done or there is none', () => {
    expect(readTickIntervalMs(clock({ phase: 'DONE' }))).toBeNull();
    expect(readTickIntervalMs(null)).toBeNull();
  });
});

describe('formatCompactWindow and readMidTime', () => {
  it('drops whole-hour minutes as the side card does ("Chiều 14–19")', () => {
    expect(formatCompactWindow('14:00', '19:00')).toBe('14–19');
    expect(formatCompactWindow('12:30', '16:00')).toBe('12:30–16');
  });

  it('keeps the minutes of an end that is not a whole hour, and writes hours the same way on both sides', () => {
    expect(formatCompactWindow('04:53', '05:30')).toBe('4:53–5:30');
    expect(formatCompactWindow('04:53', '05:00')).toBe('4:53–5');
    expect(formatCompactWindow('00:00', '05:07')).toBe('0–5:07');
    expect(formatCompactWindow('19:00', '24:00')).toBe('19–24');
  });

  it('shows a missing time as ?', () => {
    expect(formatCompactWindow(null, '08:00')).toBe('?–8');
    expect(formatCompactWindow('08:00', null)).toBe('8–?');
  });

  it('marks the middle of the shift (16:30 for 14:00–19:00)', () => {
    expect(
      readMidTime({
        startsAt: '2026-12-03T07:00:00.000Z',
        endsAt: '2026-12-03T12:00:00.000Z',
      }),
    ).toBe('16:30');
  });
});

describe('pickAttendanceFixShiftId', () => {
  const item = (
    id: string,
    kind: MyShiftHistoryItem['kind'],
  ): MyShiftHistoryItem => ({
    id,
    date: '2026-12-02',
    templateName: 'Chiều',
    checkInAt: null,
    checkOutAt: null,
    lateMinutes: null,
    kind,
    isManuallyEdited: false,
  });

  it('points the fix link at the newest shift with a missing punch', () => {
    expect(
      pickAttendanceFixShiftId([
        item('wed', 'ON_TIME'),
        item('tue', 'FORGOT_CHECK_OUT'),
        item('mon', 'ABSENT'),
      ]),
    ).toBe('tue');
    expect(pickAttendanceFixShiftId([item('wed', 'LATE')])).toBeNull();
  });
});

describe('readStoreLabel', () => {
  it('names a store by its shop handle, else by the app', () => {
    expect(readStoreLabel('greenline-bikes.myshopify.com', 'MIDA')).toBe(
      'greenline-bikes',
    );
    expect(readStoreLabel('lumen.example', 'MIDA')).toBe('lumen.example');
    expect(readStoreLabel(null, 'BLOY')).toBe('BLOY');
  });
});

describe('readCheckOutShiftId', () => {
  it('names the card shift while it is in progress or due for check-out', () => {
    expect(
      readCheckOutShiftId({ shiftId: 'shift-1', phase: 'IN_PROGRESS' }),
    ).toBe('shift-1');
    expect(
      readCheckOutShiftId({ shiftId: 'shift-1', phase: 'CHECK_OUT_DUE' }),
    ).toBe('shift-1');
  });

  it('names none once the card moves on, so the form starts over', () => {
    expect(readCheckOutShiftId({ shiftId: 'shift-2', phase: 'BEFORE' })).toBe(
      null,
    );
    expect(readCheckOutShiftId(null)).toBe(null);
  });
});
