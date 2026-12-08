import { describe, expect, it } from 'vitest';

import { readCrispOverviewPeriod } from '../read-crisp-overview-period.util';

describe('readCrispOverviewPeriod', () => {
  it('reads a week from Monday 00:00 ICT for seven days', () => {
    expect(readCrispOverviewPeriod({ weekStart: '2026-12-07' })).toEqual({
      ok: true,
      period: {
        kind: 'WEEK',
        weekStart: '2026-12-07',
        month: null,
        days: [
          '2026-12-07',
          '2026-12-08',
          '2026-12-09',
          '2026-12-10',
          '2026-12-11',
          '2026-12-12',
          '2026-12-13',
        ],
        startsAt: '2026-12-06T17:00:00.000Z',
        endsAt: '2026-12-13T17:00:00.000Z',
      },
    });
  });

  it('reads an ICT month with every day of it', () => {
    const request = readCrispOverviewPeriod({ month: '2027-02' });

    expect(request).toMatchObject({
      ok: true,
      period: {
        kind: 'MONTH',
        weekStart: null,
        month: '2027-02',
        startsAt: '2027-01-31T17:00:00.000Z',
        endsAt: '2027-02-28T17:00:00.000Z',
      },
    });
    expect(request.ok && request.period.days).toHaveLength(28);
  });

  it('wants exactly one of weekStart and month', () => {
    const error = {
      ok: false,
      error: 'Pass exactly one of weekStart or month.',
    };

    expect(readCrispOverviewPeriod({})).toEqual(error);
    expect(
      readCrispOverviewPeriod({ weekStart: '2026-12-07', month: '2026-12' }),
    ).toEqual(error);
  });

  it('refuses a malformed week or month', () => {
    expect(readCrispOverviewPeriod({ weekStart: '2026-12-08' })).toMatchObject({
      error: 'weekStart must be a Monday (YYYY-MM-DD).',
    });
    expect(readCrispOverviewPeriod({ month: '2026-13' })).toMatchObject({
      error: 'month must be in the form YYYY-MM.',
    });
  });
});
