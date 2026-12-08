import { describe, expect, it } from 'vitest';

import { isFutureActiveShift } from '../is-future-active-shift.util';

const now = new Date('2026-12-07T05:00:00.000Z');

describe('isFutureActiveShift', () => {
  it.each(['UPCOMING', 'IN_PROGRESS', 'OPEN', 'UNFILLED'])(
    'counts a %s shift that starts later',
    (status) => {
      expect(
        isFutureActiveShift(
          { status, startsAt: '2026-12-07T05:00:01.000Z' },
          now,
        ),
      ).toBe(true);
    },
  );

  it('counts a shift that starts exactly now', () => {
    expect(
      isFutureActiveShift(
        { status: 'UPCOMING', startsAt: '2026-12-07T05:00:00.000Z' },
        now,
      ),
    ).toBe(true);
  });

  it('leaves a shift that already started (past data stays)', () => {
    expect(
      isFutureActiveShift(
        { status: 'UPCOMING', startsAt: '2026-12-07T04:59:59.000Z' },
        now,
      ),
    ).toBe(false);
  });

  it.each(['CANCELLED', 'COMPLETED'])('leaves a %s shift', (status) => {
    expect(
      isFutureActiveShift(
        { status, startsAt: '2026-12-08T00:00:00.000Z' },
        now,
      ),
    ).toBe(false);
  });

  it('leaves a shift with no start (the old rows before startsAt existed)', () => {
    expect(
      isFutureActiveShift({ status: 'UPCOMING', startsAt: null }, now),
    ).toBe(false);
  });
});
