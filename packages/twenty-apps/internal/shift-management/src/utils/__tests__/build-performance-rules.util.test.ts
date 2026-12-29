import { describe, expect, it } from 'vitest';

import { buildPerformanceRules } from '../build-performance-rules.util';

describe('buildPerformanceRules', () => {
  it('lists the KPI of every month since the first one, newest first', () => {
    const { kpiMonths } = buildPerformanceRules('2026-12', [
      { month: '2026-11', patch: { kpiBloy: 9 } },
    ]);

    expect(kpiMonths.map(({ month }) => month)).toEqual([
      '2026-12',
      '2026-11',
      '2026-10',
      '2026-09',
    ]);
    expect(kpiMonths[0].kpiBloy).toBe(9);
    expect(kpiMonths[2].kpiBloy).not.toBe(9);
  });

  it('adds a review rate only when an amount changes', () => {
    const before = buildPerformanceRules('2026-12', []).reviewRates;
    const { reviewRates } = buildPerformanceRules('2026-12', [
      { month: '2026-11', patch: { kpiMida: 1 } },
      { month: '2026-12', patch: { reviewLongAmount: 99_000 } },
    ]);

    expect(before[0].fromMonth).toBeNull();
    expect(reviewRates).toHaveLength(before.length + 1);
    expect(reviewRates[reviewRates.length - 1]).toMatchObject({
      fromMonth: '2026-12',
      longAmount: 99_000,
    });
  });

  it('keeps who is a BC out of what the team reads', () => {
    const rules = buildPerformanceRules('2026-12', [
      { month: '2026-11', patch: { bcMemberIds: ['cs-2'] } },
    ]);

    expect(JSON.stringify(rules)).not.toContain('cs-2');
    expect(rules.amounts.upsellMaxAmount).toBe(400_000);
  });
});
