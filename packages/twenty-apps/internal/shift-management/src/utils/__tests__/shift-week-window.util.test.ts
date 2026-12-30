import { describe, expect, it } from 'vitest';

import {
  getRegistrationWeek,
  getWeekStartInstant,
  getWeekStart,
  hasWeekStarted,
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

  it('still returns the next Monday late on Sunday evening ICT', () => {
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

describe('getWeekStartInstant', () => {
  it('is Monday 00:00 ICT', () => {
    expect(getWeekStartInstant('2026-12-14').toISOString()).toBe(
      '2026-12-13T17:00:00.000Z',
    );
  });
});

describe('hasWeekStarted', () => {
  it('turns true at Monday 00:00 ICT', () => {
    expect(hasWeekStarted('2026-12-14', new Date('2026-12-13T16:59:59Z'))).toBe(
      false,
    );
    expect(hasWeekStarted('2026-12-14', new Date('2026-12-13T17:00:00Z'))).toBe(
      true,
    );
  });
});
