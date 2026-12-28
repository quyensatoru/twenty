import { describe, expect, it } from 'vitest';

import {
  buildBonusCsv,
  formatFhrtSeconds,
  formatMoney,
  parseFhrtSeconds,
} from '../bonus-view.util';

describe('parseFhrtSeconds', () => {
  it.each([
    ['1m7s', 67],
    ['1m 7s', 67],
    ['1:07', 67],
    ['67', 67],
    ['48.5s', 48.5],
    ['48,5', 48.5],
    ['1h 2m', 3_720],
    ['', null],
  ])('reads %j as %j', (text, seconds) => {
    expect(parseFhrtSeconds(text)).toEqual({ ok: true, seconds });
  });

  it.each(['abc', '0', '1:75', '-5', '1m 7'])('refuses %j', (text) => {
    expect(parseFhrtSeconds(text)).toEqual({ ok: false });
  });

  it.each([48.5, 67, 113.5, 300])(
    'reads back what it shows for %d',
    (value) => {
      expect(parseFhrtSeconds(formatFhrtSeconds(value))).toEqual({
        ok: true,
        seconds: value,
      });
    },
  );
});

describe('formatMoney', () => {
  it.each([
    [0, '0đ'],
    [50_000, '50.000đ'],
    [-1_929_000, '-1.929.000đ'],
  ])('writes %i as %s', (amount, text) => {
    expect(formatMoney(amount)).toBe(text);
  });
});

describe('buildBonusCsv', () => {
  it('writes one line per member and the total', () => {
    const member = {
      memberId: 'cs-1',
      memberName: 'Chloe',
      isBc: false,
      columns: {
        REVIEW: 900_000,
        FHRT: 1_000_000,
        UPSELL: 54_000,
        TESTIMONIAL: 0,
        BAD_REVIEW_HANDLING: 150_000,
        BAD_REVIEW: 0,
        VIOLATION: -50_000,
      },
      totalBonus: 2_104_000,
      totalDeduction: -50_000,
      net: 2_054_000,
      midaSeconds: 40,
      bloySeconds: 57,
      averageSeconds: 48.5,
      fhrtState: 'PASSED' as const,
      isPolicyViolation: false,
      kpiMisses: [],
    };
    const rows = buildBonusCsv([member, member], () => ['a', 'b']).split(
      /\r?\n/,
    );

    expect(rows[1]).toContain('Chloe,CS,900000,1000000,54000,0,150000,2104000');
    expect(rows[1]).toContain('a; b');
    expect(rows[3]).toContain('Tổng,,1800000');
  });
});
