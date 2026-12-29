import { describe, expect, it } from 'vitest';

import { type AppReviewRow } from '../../../src/types/app-review-row';
import { planImport, readSheetDate, readSheetSeconds } from '../plan-import';
import { type SheetRow, type SheetTab } from '../read-xlsx';

// 2026-11-01, 2026-12-01 as the sheet stores them.
const NOVEMBER = '46327';
const DECEMBER = '46357';

const tab = (rows: Record<number, SheetRow>): SheetTab =>
  new Map(Object.entries(rows).map(([row, cells]) => [Number(row), cells]));

const review = (cells: SheetRow): SheetRow => ({
  A: 'Loyalty',
  B: 'blue-kettle.myshopify.com',
  C: 'Blue Kettle',
  D: 'Great',
  E: '10 thg 11, 2026',
  F: '5',
  G: 'Chloe',
  H: NOVEMBER,
  K: '20000',
  ...cells,
});

const buildTabs = (
  patch: Record<string, Record<number, SheetRow>> = {},
): Map<string, SheetTab> =>
  new Map(
    Object.entries<Record<number, SheetRow>>({
      'All reviews': { 2: review({}) },
      'Cài đặt': { 5: { A: 'Chloe', B: 'Tom' } },
      'Thưởng khác': {},
      'Khấu trừ': {},
      'FHRT data': {},
      'Total bonus': {
        6: { B: NOVEMBER },
        12: { A: 'Chloe', B: '0', G: '0', K: '0' },
      },
      ...patch,
    }).map(([name, rows]) => [name, tab(rows)]),
  );

const plan = (
  tabs = buildTabs(),
  patch: Partial<Parameters<typeof planImport>[0]> = {},
) =>
  planImport({
    tabs,
    people: [
      { memberId: 'cs-1', names: ['Chloe'] },
      { memberId: 'bc-1', names: ['Tom'] },
    ],
    storedReviews: [],
    storedItemIds: [],
    storedMonths: [],
    lastClosedMonth: '2026-11',
    ...patch,
  });

const stored: AppReviewRow = {
  id: 'stored-1',
  appName: 'BLOY',
  externalId: '99',
  storeName: 'Blue Kettle',
  shopDomain: 'blue-kettle.myshopify.com',
  rating: 5,
  body: 'Great',
  isUpdate: false,
  publishedAt: '2026-11-09T03:00:00.000Z',
  lastEmailAt: null,
  reviewUrl: null,
  crispMessageId: null,
  originalRating: null,
  ratingCountedAt: null,
  removedAt: null,
  csMemberId: null,
  bonusDecision: null,
  isDeductionExempt: false,
};

const upsell: SheetRow = {
  A: NOVEMBER,
  B: 'Chloe',
  C: 'Upsell',
  D: 'Loyalty',
  E: 'blue-kettle.myshopify.com',
  F: '60000',
  H: 'Đã duyệt',
  J: '5 thg 11, 2026',
  K: '0',
  L: '10',
};

describe('reading cells', () => {
  it('reads both ways the sheet writes a date', () => {
    expect(readSheetDate('3 thg 1, 2026')).toBe('2026-01-03');
    expect(readSheetDate(NOVEMBER)).toBe('2026-11-01');
    expect(readSheetDate('')).toBeNull();
  });

  it('reads minutes and seconds', () => {
    expect(readSheetSeconds('1m 20s')).toBe(80);
    expect(readSheetSeconds('45s')).toBe(45);
    expect(readSheetSeconds('-')).toBeNull();
  });
});

describe('planImport', () => {
  it('leaves a review unpaid when its app misses the KPI', () => {
    const { months, mismatches } = plan();
    const [{ snapshot }] = months;

    expect(mismatches).toEqual([]);
    expect(snapshot?.isImported).toBe(true);
    expect(snapshot?.lines[0]).toMatchObject({
      memberId: 'cs-1',
      baseAmount: 20_000,
      amount: 0,
      unpaidReason: 'KPI_NOT_MET',
    });
  });

  it('says so when the totals differ from the sheet', () => {
    const { mismatches } = plan(
      buildTabs({
        'Total bonus': {
          6: { B: NOVEMBER },
          12: { A: 'Chloe', B: '20000', G: '20000', K: '20000' },
        },
      }),
    );

    expect(mismatches).toHaveLength(3);
  });

  it('keeps someone who left under their name', () => {
    const { formerNames, unmatchedCurrentNames, reviewsToCreate } = plan(
      buildTabs({ 'All reviews': { 2: review({ G: 'Lucy' }) } }),
    );

    expect(formerNames).toEqual(['Lucy']);
    expect(unmatchedCurrentNames).toEqual([]);
    expect(reviewsToCreate[0].csMemberId).toBe('former:Lucy');
  });

  it('reports a current CS the CRM does not know', () => {
    expect(
      plan(buildTabs({ 'Cài đặt': { 5: { A: 'Vanessa' } } }))
        .unmatchedCurrentNames,
    ).toEqual(['Vanessa']);
  });

  it('completes a review the CRM already has instead of adding it', () => {
    const { reviewsToCreate, reviewsToUpdate, months } = plan(buildTabs(), {
      storedReviews: [stored],
    });

    expect(reviewsToCreate).toEqual([]);
    expect(reviewsToUpdate).toEqual([
      { id: 'stored-1', data: { csMemberId: 'cs-1', bonusDecision: null } },
    ]);
    expect(months[0].snapshot?.lines[0].key).toBe('review:stored-1');
  });

  it('keeps the CS a manager chose in the CRM', () => {
    expect(
      plan(buildTabs(), {
        storedReviews: [{ ...stored, csMemberId: 'bc-1' }],
      }).reviewsToUpdate,
    ).toEqual([]);
  });

  it('adds nothing on a second run', () => {
    const tabs = buildTabs({ 'Thưởng khác': { 3: upsell } });
    const first = plan(tabs);
    const second = plan(tabs, {
      storedReviews: first.reviewsToCreate.map((row) => ({
        ...stored,
        ...row,
      })),
      storedItemIds: first.itemsToCreate.map((item) => item.id),
      storedMonths: first.months.map((month) => ({
        ...month,
        id: month.month,
        closedAt: '2026-12-29T00:00:00.000Z',
        closedById: null,
      })),
    });

    expect(first.itemsToCreate).toHaveLength(1);
    expect(second).toMatchObject({
      reviewsToCreate: [],
      reviewsToUpdate: [],
      itemsToCreate: [],
      months: [],
      skippedMonths: ['2026-11'],
    });
  });

  it('keeps an item in the month the sheet paid it', () => {
    const [item] = plan(
      buildTabs({
        'Thưởng khác': { 3: { ...upsell, N: '4 thg 12, 2026' } },
      }),
    ).itemsToCreate;

    expect(item).toMatchObject({
      occurredOn: '2026-11-01',
      trialEndsOn: null,
    });
  });

  it('leaves an open month for the CRM to compute', () => {
    const { itemsToCreate, months } = plan(
      buildTabs({
        'Thưởng khác': {
          3: { ...upsell, A: DECEMBER, J: '5 thg 12, 2026' },
        },
      }),
    );

    expect(itemsToCreate).toHaveLength(1);
    expect(months.map(({ month }) => month)).toEqual(['2026-11']);
  });

  it('counts a mistake as a deduction', () => {
    const [{ snapshot }] = plan(
      buildTabs({
        'Khấu trừ': {
          19: {
            A: '6 thg 11, 2026',
            C: 'Chloe',
            D: 'Check-in muộn',
            E: '1',
            F: '50000',
          },
        },
      }),
    ).months;

    expect(snapshot?.members[0]).toMatchObject({
      totalDeduction: -50_000,
      net: -50_000,
    });
  });
});
