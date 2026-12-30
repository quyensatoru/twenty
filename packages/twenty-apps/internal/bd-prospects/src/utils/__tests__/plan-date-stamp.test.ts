import { describe, expect, it } from 'vitest';

import { planDateStamp } from '../plan-date-stamp';

const now = '2026-12-30T03:00:00.000Z';
const earlier = '2026-12-01T03:00:00.000Z';

describe('planDateStamp', () => {
  it('stamps once and keeps a date already there', () => {
    expect(planDateStamp({ isReached: true, stampedAt: null, now })).toBe(now);
    expect(
      planDateStamp({ isReached: true, stampedAt: earlier, now }),
    ).toBeUndefined();
  });

  it('clears the date when the record moves back', () => {
    expect(
      planDateStamp({ isReached: false, stampedAt: earlier, now }),
    ).toBeNull();
    expect(
      planDateStamp({ isReached: false, stampedAt: null, now }),
    ).toBeUndefined();
  });
});
