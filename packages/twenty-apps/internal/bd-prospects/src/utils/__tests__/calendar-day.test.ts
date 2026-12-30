import { describe, expect, it } from 'vitest';

import {
  addDays,
  addMonths,
  countDaysBetween,
  getMonthGrid,
  getNextMonday,
} from '../calendar-day';

describe('calendar days', () => {
  it('crosses months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2026-12-31', 1)).toBe('2027-01-01');
    expect(countDaysBetween('2026-12-30', '2027-01-02')).toBe(3);
  });

  it('never offers today as next Monday', () => {
    expect(getNextMonday('2026-12-30')).toBe('2027-01-04');
    expect(getNextMonday('2027-01-04')).toBe('2027-01-11');
    expect(getNextMonday('2027-01-03')).toBe('2027-01-04');
  });

  it('starts the grid on a Monday', () => {
    const grid = getMonthGrid('2026-12-30');

    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-11-30');
    expect(grid[41]).toBe('2027-01-10');
  });
});
