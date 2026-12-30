import { describe, expect, it } from 'vitest';

import { getBdPeriod, getTargetMonth } from '../bd-period';

describe('getBdPeriod', () => {
  it('starts the month at midnight in Vietnam', () => {
    expect(getBdPeriod('month', 0, new Date('2026-12-31T16:59:00Z'))).toEqual({
      start: '2026-11-30T17:00:00.000Z',
      end: '2026-12-31T17:00:00.000Z',
      label: '12/2026',
    });
    expect(
      getBdPeriod('month', 0, new Date('2026-12-31T17:00:00Z')).label,
    ).toBe('01/2027');
  });

  it('runs a week from Monday to Sunday, across the year end', () => {
    const now = new Date('2027-01-03T10:00:00Z');

    expect(getBdPeriod('week', 0, now)).toEqual({
      start: '2026-12-27T17:00:00.000Z',
      end: '2027-01-03T17:00:00.000Z',
      label: '28/12 - 03/01/2027',
    });
    expect(getBdPeriod('week', -1, now).end).toBe('2026-12-27T17:00:00.000Z');
  });

  it('measures a week against the month reached so far', () => {
    const now = new Date('2026-12-30T03:00:00Z');
    const week = getBdPeriod('week', 0, now);

    expect(getTargetMonth(week, now).label).toBe('12/2026');
    expect(getTargetMonth(week, new Date('2027-01-20T03:00:00Z')).label).toBe(
      '01/2027',
    );
  });
});
