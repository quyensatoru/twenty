import { describe, expect, it } from 'vitest';

import {
  getMonthInstantRange,
  getPreviousIctMonth,
  hasMonthEnded,
  isMonthValue,
  readTimesheetMonth,
} from '../timesheet-month.util';
import {
  areTimesheetValuesEqual,
  countConfirmations,
  hasTimesheetActivity,
  pickRowPerMember,
  readTimesheetValues,
  sumTimesheetValues,
  toTimesheetRowViews,
} from '../timesheet-rows.util';
import { buildTimesheetRow } from './timesheet-fixtures';

describe('timesheet month helpers', () => {
  it.each(['2026-11', '2026-01', '2026-12'])('accepts %s', (value) => {
    expect(isMonthValue(value)).toBe(true);
  });

  it.each([
    '2026-13',
    '2026-00',
    '26-11',
    '2026-1',
    '2026-11-01',
    '',
    202611,
    null,
  ])('rejects %s', (value) => {
    expect(isMonthValue(value)).toBe(false);
  });

  it('falls back only when the month is missing, and rejects a malformed one', () => {
    expect(readTimesheetMonth(undefined, '2026-11')).toEqual({
      ok: true,
      month: '2026-11',
    });
    expect(readTimesheetMonth('', '2026-11')).toEqual({
      ok: true,
      month: '2026-11',
    });
    expect(readTimesheetMonth('2026-10', '2026-11')).toEqual({
      ok: true,
      month: '2026-10',
    });
    expect(readTimesheetMonth('Nov 2026', '2026-11')).toEqual({
      ok: false,
      error: 'month must be in the form YYYY-MM.',
    });
    expect(readTimesheetMonth(undefined, null)).toEqual({
      ok: false,
      error: 'month must be in the form YYYY-MM.',
    });
  });

  it('names the previous month by the ICT calendar, across a year and at the ICT midnight', () => {
    expect(getPreviousIctMonth(new Date('2026-12-07T09:00:00+07:00'))).toBe(
      '2026-11',
    );
    expect(getPreviousIctMonth(new Date('2027-01-02T09:00:00+07:00'))).toBe(
      '2026-12',
    );
    // 17:30Z on the 30th is already 00:30 on 1 December in ICT.
    expect(getPreviousIctMonth(new Date('2026-11-30T17:30:00Z'))).toBe(
      '2026-11',
    );
  });

  it('bounds the month in UTC instants of its ICT midnights', () => {
    expect(getMonthInstantRange('2026-11')).toEqual({
      startsAt: '2026-10-31T17:00:00.000Z',
      endsAt: '2026-11-30T17:00:00.000Z',
    });
    expect(getMonthInstantRange('2026-12').endsAt).toBe(
      '2026-12-31T17:00:00.000Z',
    );
  });

  it('knows when a month has ended', () => {
    expect(
      hasMonthEnded('2026-11', new Date('2026-12-01T00:00:00+07:00')),
    ).toBe(true);
    expect(
      hasMonthEnded('2026-11', new Date('2026-11-30T23:59:00+07:00')),
    ).toBe(false);
  });
});

describe('timesheet rows', () => {
  it('keeps the oldest row of each member', () => {
    const rows = [
      buildTimesheetRow({ id: 'a1', memberId: 'member-1' }),
      buildTimesheetRow({ id: 'b', memberId: 'member-2' }),
      buildTimesheetRow({ id: 'a2', memberId: 'member-1' }),
    ];

    expect(pickRowPerMember(rows).map((row) => row.id)).toEqual(['a1', 'b']);
  });

  it('sorts by name with Vietnamese collation and falls back to the member id', () => {
    const rows = [
      buildTimesheetRow({ id: 'r1', memberId: 'member-1' }),
      buildTimesheetRow({ id: 'r2', memberId: 'member-2' }),
      buildTimesheetRow({ id: 'r3', memberId: 'member-3' }),
    ];
    const names = new Map<string, string | null>([
      ['member-1', 'Trần Minh'],
      ['member-2', 'An Nguyễn'],
    ]);

    expect(toTimesheetRowViews(rows, names).map((row) => row.id)).toEqual([
      'r2',
      'r1',
      'r3',
    ]);
    expect(toTimesheetRowViews(rows, names)[0].memberName).toBe('An Nguyễn');
    expect(toTimesheetRowViews(rows, names)[2].memberName).toBeNull();
  });

  it('sums every figure for the total row', () => {
    const total = sumTimesheetValues([
      buildTimesheetRow({
        regularMinutes: 100,
        lateCount: 1,
        convertedMinutes: 100,
      }),
      buildTimesheetRow({
        regularMinutes: 50,
        holiday2Minutes: 30,
        lateCount: 2,
        convertedMinutes: 110,
      }),
    ]);

    expect(total).toEqual(
      expect.objectContaining({
        regularMinutes: 150,
        holiday2Minutes: 30,
        lateCount: 3,
        convertedMinutes: 210,
      }),
    );
  });

  it('counts confirmations by state', () => {
    expect(
      countConfirmations([
        buildTimesheetRow({ confirmation: 'PENDING' }),
        buildTimesheetRow({ confirmation: 'CONFIRMED' }),
        buildTimesheetRow({ confirmation: 'CONFIRMED' }),
        buildTimesheetRow({ confirmation: 'DISPUTED' }),
      ]),
    ).toEqual({ pending: 1, confirmed: 2, disputed: 1 });
  });

  it('compares only the figures of two rows', () => {
    const row = buildTimesheetRow({ regularMinutes: 60 });

    expect(
      areTimesheetValuesEqual(
        readTimesheetValues(row),
        readTimesheetValues({ ...row, confirmation: 'CONFIRMED' }),
      ),
    ).toBe(true);
    expect(
      areTimesheetValuesEqual(readTimesheetValues(row), {
        ...readTimesheetValues(row),
        lateMinutes: 1,
      }),
    ).toBe(false);
  });

  it('tells an all-zero month from one with something to show', () => {
    expect(hasTimesheetActivity(readTimesheetValues(buildTimesheetRow()))).toBe(
      false,
    );
    expect(
      hasTimesheetActivity(
        readTimesheetValues(buildTimesheetRow({ lateCancelCount: 1 })),
      ),
    ).toBe(true);
  });
});
