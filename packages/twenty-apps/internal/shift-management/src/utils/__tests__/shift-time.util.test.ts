import { describe, expect, it } from 'vitest';

import {
  formatWorkingHours,
  getScheduledMinutes,
  getShiftEndUtcMillis,
  getShiftStartUtcMillis,
  getTodayIct,
  parseHHmm,
} from '../shift-time.util';

describe('parseHHmm', () => {
  it('parses HH:mm into minutes of day', () => {
    expect(parseHHmm('00:00')).toBe(0);
    expect(parseHHmm('05:30')).toBe(330);
    expect(parseHHmm('09:30')).toBe(570);
    expect(parseHHmm('24:00')).toBe(1440);
  });

  it('throws on malformed input', () => {
    expect(() => parseHHmm('25:00')).toThrow();
    expect(() => parseHHmm('5:0')).toThrow();
  });
});

describe('getTodayIct', () => {
  it('formats the ICT calendar date as YYYY-MM-DD', () => {
    // 2026-08-11T18:00:00Z is already 2026-08-12 01:00 ICT (UTC+7).
    expect(getTodayIct(new Date('2026-08-11T18:00:00Z'))).toBe('2026-08-12');
    expect(getTodayIct(new Date('2026-08-11T10:00:00Z'))).toBe('2026-08-11');
  });
});

describe('getShiftStartUtcMillis', () => {
  it('returns the UTC instant of a shift start (ICT -7h)', () => {
    // 2026-08-15 14:00 ICT = 2026-08-15 07:00 UTC.
    expect(getShiftStartUtcMillis('2026-08-15', '14:00')).toBe(
      new Date('2026-08-15T07:00:00Z').getTime(),
    );
  });

  it('gates registration once "now" is past the start instant', () => {
    const startMillis = getShiftStartUtcMillis('2026-08-15', '14:00');

    // 22:00 ICT.
    expect(new Date('2026-08-15T15:00:00Z').getTime() >= startMillis).toBe(
      true,
    );
    // 12:00 ICT.
    expect(new Date('2026-08-15T05:00:00Z').getTime() >= startMillis).toBe(
      false,
    );
  });
});

describe('getShiftEndUtcMillis', () => {
  it('returns the UTC instant of a same-day shift end (ICT -7h)', () => {
    // 2026-08-13 17:00 ICT = 2026-08-13 10:00 UTC.
    expect(getShiftEndUtcMillis('2026-08-13', '09:00', '17:00')).toBe(
      new Date('2026-08-13T10:00:00Z').getTime(),
    );
  });

  it('wraps past midnight for an overnight shift (end <= start)', () => {
    // 19:00 -> 05:00 ends 05:00 the next ICT day = 2026-08-13 22:00 UTC.
    expect(getShiftEndUtcMillis('2026-08-13', '19:00', '05:00')).toBe(
      new Date('2026-08-13T22:00:00Z').getTime(),
    );
  });

  it('gates a check-in as too late once "now" is past the end instant', () => {
    const endMillis = getShiftEndUtcMillis('2026-08-13', '09:00', '17:00');

    // 18:00 ICT.
    expect(new Date('2026-08-13T11:00:00Z').getTime() > endMillis).toBe(true);
    // 12:00 ICT.
    expect(new Date('2026-08-13T05:00:00Z').getTime() > endMillis).toBe(false);
  });
});

describe('getScheduledMinutes', () => {
  it('measures a same-day window', () => {
    expect(getScheduledMinutes('09:00', '17:00')).toBe(480);
  });

  it('wraps an overnight window past midnight', () => {
    expect(getScheduledMinutes('22:00', '06:00')).toBe(480);
  });

  it('returns 0 when the window is incomplete', () => {
    expect(getScheduledMinutes(null, '17:00')).toBe(0);
    expect(getScheduledMinutes('09:00', null)).toBe(0);
  });
});

describe('formatWorkingHours', () => {
  it('formats minutes as X.XXh', () => {
    expect(formatWorkingHours(465)).toBe('7.75h');
    expect(formatWorkingHours(0)).toBe('0.00h');
  });
});
