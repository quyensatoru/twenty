import { describe, expect, it } from 'vitest';

import {
  computeLateMinutes,
  computeWorkingMinutes,
} from '../derive-attendance.util';
import {
  buildNightShift,
  buildShift,
  ictInstant,
  NIGHT_SHIFT_DATE,
} from './attendance-fixtures';

const AFTERNOON = buildShift();
const AFTERNOON_WINDOW = {
  startsAt: AFTERNOON.startsAt as string,
  endsAt: AFTERNOON.endsAt as string,
};

const workingMinutesAt = (
  checkOutTime: string,
  earlyCheckOutToleranceMinutes = 10,
) =>
  computeWorkingMinutes({
    ...AFTERNOON_WINDOW,
    checkOutAt: ictInstant(checkOutTime).toISOString(),
    earlyCheckOutToleranceMinutes,
  });

describe('computeWorkingMinutes', () => {
  it('pays the scheduled minutes for an on-time check-out', () => {
    expect(workingMinutesAt('19:00')).toBe(300);
  });

  it('caps a late check-out at the scheduled minutes', () => {
    expect(workingMinutesAt('21:00')).toBe(300);
  });

  it('pays the scheduled minutes when the check-out is exactly the tolerance early', () => {
    expect(workingMinutesAt('18:50')).toBe(300);
  });

  it('pays up to the check-out when it is more than the tolerance early', () => {
    expect(workingMinutesAt('18:40')).toBe(280);
  });

  it('pays up to the check-out when it is even seconds past the tolerance', () => {
    expect(
      computeWorkingMinutes({
        ...AFTERNOON_WINDOW,
        checkOutAt: new Date(
          ictInstant('18:50').getTime() - 30_000,
        ).toISOString(),
        earlyCheckOutToleranceMinutes: 10,
      }),
    ).toBe(289);
  });

  it('pays nothing for a check-out before the start', () => {
    expect(workingMinutesAt('13:30')).toBe(0);
  });

  it('measures a night shift from its own start', () => {
    const night = buildNightShift();

    expect(
      computeWorkingMinutes({
        startsAt: night.startsAt as string,
        endsAt: night.endsAt as string,
        checkOutAt: ictInstant('03:30', NIGHT_SHIFT_DATE).toISOString(),
        earlyCheckOutToleranceMinutes: 10,
      }),
    ).toBe(210);
  });
});

describe('computeLateMinutes', () => {
  const lateMinutesAt = (checkInTime: string, lateAfterMinutes = 5) =>
    computeLateMinutes({
      startsAt: AFTERNOON_WINDOW.startsAt,
      checkInAt: ictInstant(checkInTime).toISOString(),
      lateAfterMinutes,
    });

  it('is null for an early or on-time check-in', () => {
    expect(lateMinutesAt('13:50')).toBeNull();
    expect(lateMinutesAt('14:00')).toBeNull();
  });

  it('is null up to the allowed lateness and the full minutes after it', () => {
    expect(lateMinutesAt('14:05')).toBeNull();
    expect(lateMinutesAt('14:06')).toBe(6);
    expect(lateMinutesAt('14:11')).toBe(11);
  });

  it('is late from the first second past the allowed lateness', () => {
    expect(
      computeLateMinutes({
        startsAt: AFTERNOON_WINDOW.startsAt,
        checkInAt: new Date(
          ictInstant('14:05').getTime() + 30_000,
        ).toISOString(),
        lateAfterMinutes: 5,
      }),
    ).toBe(5);
  });
});
