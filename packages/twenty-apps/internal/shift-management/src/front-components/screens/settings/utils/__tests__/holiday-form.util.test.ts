import { describe, expect, it } from 'vitest';

import { type SpecialDayRow } from '../../../../../types/special-day-row';
import {
  buildHolidayForm,
  formatHolidayDate,
  readHolidayPayload,
  sortHolidays,
} from '../holiday-form.util';

const buildHoliday = (
  overrides: Partial<SpecialDayRow> = {},
): SpecialDayRow => ({
  id: 'holiday-1',
  name: 'Quốc khánh',
  kind: 'SPECIFIC',
  month: null,
  day: null,
  date: '2026-09-02',
  multiplier: 2,
  isActive: true,
  ...overrides,
});

describe('buildHolidayForm', () => {
  it('defaults a new holiday to ×2', () => {
    expect(buildHolidayForm(null)).toEqual({
      date: '',
      name: '',
      multiplier: '2',
      isActive: true,
    });
  });

  it('reads a ×1.5 holiday', () => {
    expect(buildHolidayForm(buildHoliday({ multiplier: 1.5 })).multiplier).toBe(
      '1.5',
    );
  });
});

describe('readHolidayPayload', () => {
  it('builds the payload with the multiplier as a number', () => {
    expect(
      readHolidayPayload(
        {
          date: '2026-09-01',
          name: ' Nghỉ lễ ',
          multiplier: '1.5',
          isActive: true,
        },
        'holiday-1',
      ),
    ).toEqual({
      ok: true,
      payload: {
        id: 'holiday-1',
        date: '2026-09-01',
        name: 'Nghỉ lễ',
        multiplier: 1.5,
        isActive: true,
      },
    });
  });

  it('rejects a day that does not exist and an empty name', () => {
    expect(
      readHolidayPayload(
        { date: '2026-02-30', name: 'x', multiplier: '2', isActive: true },
        null,
      ),
    ).toEqual({
      ok: false,
      error: { message: 'Date must be a real day, as YYYY-MM-DD.' },
    });
    expect(
      readHolidayPayload(
        { date: '2026-09-01', name: ' ', multiplier: '2', isActive: true },
        null,
      ),
    ).toEqual({ ok: false, error: { message: 'Holiday name is required.' } });
  });
});

describe('formatHolidayDate', () => {
  it('shows a dated holiday in full and a yearly one as day/month', () => {
    expect(formatHolidayDate(buildHoliday())).toEqual({
      kind: 'DATE',
      text: '02/09/2026',
    });
    expect(
      formatHolidayDate(
        buildHoliday({ kind: 'YEARLY', date: null, month: 1, day: 1 }),
      ),
    ).toEqual({ kind: 'YEARLY', text: '01/01' });
  });
});

describe('sortHolidays', () => {
  it('orders by date, yearly after dated, switched-off last', () => {
    expect(
      sortHolidays([
        buildHoliday({ id: 'off', isActive: false, date: '2026-01-01' }),
        buildHoliday({ id: 'yearly', date: null, month: 4, day: 30 }),
        buildHoliday({ id: 'later', date: '2027-01-01' }),
        buildHoliday({ id: 'sooner', date: '2026-09-01' }),
      ]).map((holiday) => holiday.id),
    ).toEqual(['sooner', 'later', 'yearly', 'off']);
  });
});
