import { describe, expect, it } from 'vitest';

import { type BonusMonthRow } from '../../types/bonus-rows';
import { buildFhrtMonths } from '../build-fhrt-months.util';

const input = (seconds: number | null) => ({
  midaSeconds: seconds,
  bloySeconds: seconds,
  isPolicyViolation: false,
});

const month = (patch: Partial<BonusMonthRow>): BonusMonthRow => ({
  id: 'month',
  month: '2026-11',
  configPatch: null,
  memberInputs: {},
  snapshot: null,
  closedAt: null,
  closedById: null,
  ...patch,
});

const names = new Map([['cs-1', 'Chloe']]);

describe('buildFhrtMonths', () => {
  it('ranks the fastest first and lists a BC without a rank', () => {
    const [{ entries }] = buildFhrtMonths(
      [
        month({
          configPatch: { bcMemberIds: ['bc'] },
          memberInputs: {
            slow: input(200),
            bc: input(10),
            'cs-1': input(40),
          },
        }),
      ],
      names,
    );

    expect(entries.map(({ memberId, rank }) => [memberId, rank])).toEqual([
      ['cs-1', 1],
      ['slow', 2],
      ['bc', null],
    ]);
    expect(entries[0].amount).toBeGreaterThan(0);
    expect(entries[1].amount).toBe(0);
  });

  it('skips months without an FHRT and starts with the newest', () => {
    const months = buildFhrtMonths(
      [
        month({ month: '2026-09', memberInputs: { 'cs-1': input(70) } }),
        month({ month: '2026-10', memberInputs: { 'cs-1': input(null) } }),
        month({ month: '2026-11', memberInputs: { 'cs-1': input(80) } }),
      ],
      names,
    );

    expect(months.map((entry) => entry.month)).toEqual(['2026-11', '2026-09']);
  });
});
