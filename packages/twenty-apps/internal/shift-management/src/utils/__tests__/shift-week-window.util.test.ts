import { describe, expect, it } from 'vitest';

import {
  getRegistrationDeadline,
  getRegistrationWeek,
  getWeekStart,
} from '../shift-week-window.util';

describe('getWeekStart', () => {
  it('returns a Monday unchanged', () => {
    expect(getWeekStart('2026-12-07')).toBe('2026-12-07');
  });

  it('returns the Monday before a mid-week date', () => {
    expect(getWeekStart('2026-12-10')).toBe('2026-12-07');
  });

  it('returns the Monday six days back for a Sunday', () => {
    expect(getWeekStart('2026-12-13')).toBe('2026-12-07');
  });

  it('crosses a year boundary', () => {
    expect(getWeekStart('2027-01-01')).toBe('2026-12-28');
  });

  it('crosses a leap-day month boundary', () => {
    expect(getWeekStart('2028-03-01')).toBe('2028-02-28');
  });
});

describe('getRegistrationWeek', () => {
  it('returns the next Monday for a Monday morning', () => {
    expect(getRegistrationWeek(new Date('2026-12-07T10:00:00Z'))).toBe(
      '2026-12-14',
    );
  });

  it('returns the next Monday for a mid-week instant', () => {
    expect(getRegistrationWeek(new Date('2026-12-10T05:00:00Z'))).toBe(
      '2026-12-14',
    );
  });

  it('still returns the next Monday on Sunday evening ICT, after the deadline', () => {
    // 16:59:30 UTC is 23:59:30 ICT Sunday 2026-12-13.
    expect(getRegistrationWeek(new Date('2026-12-13T16:59:30Z'))).toBe(
      '2026-12-14',
    );
  });

  it('rolls to the following week at Monday 00:00 ICT, while the UTC date is still Sunday', () => {
    expect(getRegistrationWeek(new Date('2026-12-13T17:00:00Z'))).toBe(
      '2026-12-21',
    );
  });

  it('crosses a year boundary', () => {
    expect(getRegistrationWeek(new Date('2026-12-30T05:00:00Z'))).toBe(
      '2027-01-04',
    );
  });
});

describe('getRegistrationDeadline', () => {
  it('is the Sunday before the week start at the deadline time ICT', () => {
    expect(getRegistrationDeadline('2026-12-14', '23:59').toISOString()).toBe(
      '2026-12-13T16:59:00.000Z',
    );
  });

  it('applies another deadline time on the same Sunday', () => {
    expect(getRegistrationDeadline('2026-12-14', '12:00').toISOString()).toBe(
      '2026-12-13T05:00:00.000Z',
    );
  });

  it('crosses a year boundary', () => {
    expect(getRegistrationDeadline('2027-01-04', '23:59').toISOString()).toBe(
      '2027-01-03T16:59:00.000Z',
    );
  });

  it('rejects a malformed deadline time', () => {
    expect(() => getRegistrationDeadline('2026-12-14', '9pm')).toThrow(
      'Invalid HH:mm time: 9pm',
    );
  });
});
