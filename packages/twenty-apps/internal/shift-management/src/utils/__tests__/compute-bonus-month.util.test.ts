import { describe, expect, it } from 'vitest';

import { type AppReviewRow } from '../../types/app-review-row';
import { type BonusItemRow } from '../../types/bonus-rows';
import { type TimesheetShiftRow } from '../../types/timesheet-shift-row';
import {
  type BonusMonthInput,
  computeBonusMonth,
  isBonusMonthReady,
} from '../compute-bonus-month.util';
import { resolveBonusConfig } from '../resolve-bonus-config.util';

const MONTH = '2026-11';

const buildReview = (patch: Partial<AppReviewRow> = {}): AppReviewRow => ({
  id: 'review-1',
  appName: 'EU',
  externalId: '1',
  storeName: 'Blue Kettle',
  shopDomain: 'blue-kettle.myshopify.com',
  rating: 5,
  body: '',
  isUpdate: false,
  publishedAt: '2026-11-10T03:00:00.000Z',
  lastEmailAt: null,
  reviewUrl: null,
  crispMessageId: null,
  originalRating: null,
  ratingCountedAt: null,
  removedAt: null,
  csMemberId: 'cs-1',
  bonusDecision: null,
  isDeductionExempt: false,
  ...patch,
});

const buildItem = (patch: Partial<BonusItemRow> = {}): BonusItemRow => ({
  id: 'item-1',
  kind: 'UPSELL',
  status: 'APPROVED',
  memberId: 'cs-1',
  occurredOn: '2026-11-05',
  appName: 'BLOY',
  shopDomain: 'blue-kettle.myshopify.com',
  chatUrl: null,
  note: null,
  oldPlanPrice: 0,
  newPlanPrice: 10,
  trialEndsOn: null,
  reviewId: null,
  shiftId: null,
  quantity: 1,
  manualAmount: null,
  submittedById: null,
  decidedById: null,
  decidedAt: null,
  decisionNote: null,
  createdAt: '2026-11-05T00:00:00.000Z',
  ...patch,
});

const buildShift = (
  patch: Partial<TimesheetShiftRow> = {},
): TimesheetShiftRow => ({
  id: 'shift-1',
  date: '2026-11-03',
  memberId: 'cs-1',
  status: 'COMPLETED',
  templateCode: 'C1',
  templateName: 'Ca 1',
  startTime: '09:00',
  endTime: '14:00',
  startsAt: '2026-11-03T02:00:00.000Z',
  endsAt: '2026-11-03T07:00:00.000Z',
  checkInAt: null,
  checkOutAt: null,
  checkInLateMinutes: 0,
  workingMinutes: 300,
  rateMultiplier: 1,
  source: null,
  isLateCancel: false,
  previousStartTime: null,
  previousEndTime: null,
  cancelledViaRequest: false,
  ...patch,
});

const passed = {
  midaSeconds: 80,
  bloySeconds: 80,
  isPolicyViolation: false,
};

const compute = (patch: Partial<BonusMonthInput> = {}) =>
  computeBonusMonth({
    month: MONTH,
    config: resolveBonusConfig(patch.month ?? MONTH, []),
    members: [{ memberId: 'cs-1', memberName: 'Chloe', isListed: true }],
    memberInputs: { 'cs-1': passed },
    reviews: [],
    items: [],
    disputes: [],
    shifts: [],
    hourlyRateByTemplateCode: new Map(),
    closedMonths: [],
    ...patch,
  });

const repeatReviews = (
  count: number,
  patch: Partial<AppReviewRow>,
): AppReviewRow[] =>
  Array.from({ length: count }, (_unused, index) =>
    buildReview({ ...patch, id: `${patch.appName}-${index}` }),
  );

describe('5★ reviews', () => {
  it.each([
    ['2026-11', 0, 20_000],
    ['2026-11', 149, 20_000],
    ['2026-11', 150, 80_000],
    ['2026-11', 350, 80_000],
    ['2026-11', 351, 150_000],
    ['2026-10', 150, 50_000],
    ['2026-10', 351, 100_000],
  ])('in %s a review of %i characters pays %i', (month, length, amount) => {
    const { members } = compute({
      month,
      reviews: [
        buildReview({
          body: 'a'.repeat(length),
          publishedAt: `${month}-10T03:00:00.000Z`,
        }),
      ],
    });

    expect(members[0].columns.REVIEW).toBe(amount);
  });

  it('pays only the apps whose KPI is met and says what is missing', () => {
    const { members, lines } = compute({
      reviews: [
        ...repeatReviews(2, { appName: 'BLOY' }),
        ...repeatReviews(3, { appName: 'MIDA' }),
        ...repeatReviews(1, { appName: 'EU' }),
      ],
    });

    expect(members[0].columns.REVIEW).toBe(60_000);
    expect(members[0].kpiMisses).toEqual([
      { appName: 'MIDA', count: 3, target: 5 },
    ]);
    expect(
      lines.filter((line) => line.unpaidReason === 'KPI_NOT_MET'),
    ).toHaveLength(3);
  });

  it('pays every review before the first KPI month', () => {
    expect(
      compute({
        month: '2026-08',
        reviews: repeatReviews(1, {
          appName: 'BLOY',
          publishedAt: '2026-08-10T03:00:00.000Z',
        }),
      }).members[0].columns.REVIEW,
    ).toBe(20_000);
  });

  it('pays a BC the flat rate, without length, KPI or FHRT', () => {
    const { members } = compute({
      config: { ...resolveBonusConfig(MONTH, []), bcMemberIds: ['cs-1'] },
      memberInputs: {},
      reviews: [
        buildReview({ appName: 'BLOY' }),
        buildReview({ id: 'bad', rating: 2 }),
      ],
    });

    expect(members[0]).toMatchObject({
      totalBonus: 200_000,
      totalDeduction: -100_000,
      net: 100_000,
      fhrtState: 'NOT_REQUIRED',
    });
  });

  it('ignores duplicates and dates a review by the ICT day', () => {
    const { lines } = compute({
      reviews: [
        buildReview({ bonusDecision: 'DUPLICATE' }),
        buildReview({ id: 'next', publishedAt: '2026-11-30T17:00:00.000Z' }),
        buildReview({ id: 'last', publishedAt: '2026-11-30T16:59:00.000Z' }),
      ],
    });

    expect(lines.map((line) => line.key)).toEqual(['review:last']);
  });
});

describe('bad reviews', () => {
  it.each([
    [4, -50_000],
    [3, -70_000],
    [2, -100_000],
    [1, -200_000],
  ])('deducts for %i★', (rating, amount) => {
    expect(
      compute({ reviews: [buildReview({ rating })] }).members[0].totalDeduction,
    ).toBe(amount);
  });

  it('deducts nothing from an exempt review', () => {
    expect(
      compute({
        reviews: [buildReview({ rating: 1, isDeductionExempt: true })],
      }).members[0].net,
    ).toBe(0);
  });

  const raised = buildReview({
    originalRating: 2,
    ratingCountedAt: '2026-12-05T03:00:00.000Z',
  });

  it('cancels the deduction when the review reached 5★ before the month was closed', () => {
    expect(compute({ reviews: [raised] }).lines).toEqual([]);
    expect(
      compute({ month: '2026-12', reviews: [raised] }).members[0],
    ).toMatchObject({ columns: { REVIEW: 20_000, BAD_REVIEW_HANDLING: 0 } });
  });

  it('refunds a deduction of a closed month to the CS it was taken from, and pays the one who raised it', () => {
    const closed = compute({
      reviews: [buildReview({ rating: 2 })],
    });
    const { members } = compute({
      month: '2026-12',
      members: [
        { memberId: 'cs-1', memberName: 'Chloe', isListed: true },
        { memberId: 'cs-2', memberName: 'Emma', isListed: true },
      ],
      memberInputs: { 'cs-1': passed, 'cs-2': passed },
      reviews: [raised],
      items: [
        buildItem({
          kind: 'BAD_REVIEW_UPDATED',
          memberId: 'cs-2',
          reviewId: 'review-1',
          occurredOn: '2026-12-05',
        }),
      ],
      closedMonths: [
        {
          month: MONTH,
          snapshot: { config: resolveBonusConfig(MONTH, []), ...closed },
        },
      ],
    });

    expect(members.map((member) => member.net)).toEqual([100_000, 120_000]);
  });
});

describe('FHRT', () => {
  const members = ['a', 'b', 'c', 'd', 'e'].map((memberId) => ({
    memberId,
    memberName: memberId,
    isListed: true,
  }));
  const seconds = (value: number) => ({
    midaSeconds: value,
    bloySeconds: value,
    isPolicyViolation: false,
  });

  it('pays the top 3 under a minute and lets ties share a rank', () => {
    const result = compute({
      members,
      memberInputs: {
        a: seconds(40),
        b: seconds(40),
        c: seconds(50),
        d: seconds(59.9),
        e: seconds(60),
      },
    });

    expect(result.members.map((member) => member.columns.FHRT)).toEqual([
      1_000_000, 1_000_000, 500_000, 0, 0,
    ]);
  });

  it.each([
    [299.9, false, 20_000],
    [300, false, 0],
    [80, true, 0],
  ])(
    'an average of %d with policy violation %s leaves a bonus of %i, deductions kept',
    (average, isPolicyViolation, totalBonus) => {
      expect(
        compute({
          memberInputs: { 'cs-1': { ...seconds(average), isPolicyViolation } },
          reviews: [buildReview(), buildReview({ id: 'bad', rating: 4 })],
        }).members[0],
      ).toMatchObject({ totalBonus, totalDeduction: -50_000 });
    },
  );
});

describe('other bonuses', () => {
  it.each([
    [0, 10, 60_000],
    [10, 49, 234_000],
    [0, 129, 400_000],
    [0, 29.9, 179_000],
    [49, 10, 0],
  ])(
    'an upsell from $%d to $%d pays %i',
    (oldPlanPrice, newPlanPrice, amount) => {
      expect(
        compute({ items: [buildItem({ oldPlanPrice, newPlanPrice })] })
          .members[0].columns.UPSELL,
      ).toBe(amount);
    },
  );

  it('caps the upsells of one store together', () => {
    expect(
      compute({
        items: [
          buildItem({ occurredOn: '2026-10-05', newPlanPrice: 50 }),
          buildItem({ id: 'item-2', oldPlanPrice: 50, newPlanPrice: 100 }),
        ],
      }).members[0].columns.UPSELL,
    ).toBe(100_000);
  });

  it('pays an upsell in the month its trial ends', () => {
    const items = [
      buildItem({ occurredOn: '2026-10-25', trialEndsOn: '2026-11-08' }),
    ];

    expect(compute({ items }).members[0].columns.UPSELL).toBe(60_000);
    expect(compute({ month: '2026-10', items }).lines).toEqual([]);
  });

  it('counts approved items only and keeps the month open while one waits', () => {
    const { members, todo } = compute({
      items: [
        buildItem({ status: 'PENDING' }),
        buildItem({ id: 'item-2', kind: 'TESTIMONIAL' }),
        buildItem({ id: 'item-3', kind: 'TESTIMONIAL', status: 'REJECTED' }),
      ],
    });

    expect(members[0].totalBonus).toBe(300_000);
    expect(todo.pendingItemCount).toBe(1);
    expect(isBonusMonthReady(todo)).toBe(false);
  });
});

describe('violations', () => {
  it('deducts 20,000 per chat mistake, 50,000 per attendance mistake and the typed amount of an absence', () => {
    const { members } = compute({
      items: [
        buildItem({ kind: 'NOT_RESOLVED', quantity: 3 }),
        buildItem({ id: 'absence', kind: 'ABSENCE', manualAmount: 125_000 }),
      ],
      shifts: [
        buildShift({ checkInLateMinutes: 7 }),
        buildShift({ id: 'shift-2', status: 'AUTO_CLOSED' }),
        buildShift({
          id: 'shift-3',
          status: 'CANCELLED',
          checkInLateMinutes: 9,
        }),
      ],
    });

    expect(members[0].columns.VIOLATION).toBe(-285_000);
  });

  it('asks for the amount of an absent shift until it is logged or waived', () => {
    const shifts = [buildShift({ status: 'ABSENT', rateMultiplier: 2 })];
    const hourlyRateByTemplateCode = new Map([['C1', 25_000]]);

    expect(
      compute({ shifts, hourlyRateByTemplateCode }).todo.absentShifts,
    ).toMatchObject([{ shiftId: 'shift-1', suggestedAmount: 250_000 }]);
    expect(
      compute({
        shifts,
        items: [buildItem({ kind: 'ABSENCE', shiftId: 'shift-1' })],
      }).todo.absentShifts,
    ).toEqual([]);
  });

  it('drops a deduction once its dispute is accepted', () => {
    const dispute = {
      id: 'dispute-1',
      lineKey: 'late:shift-1',
      month: MONTH,
      memberId: 'cs-1',
      reason: 'Đã báo trước',
      reply: null,
      resolvedById: null,
      resolvedAt: null,
    };
    const shifts = [buildShift({ checkInLateMinutes: 7 })];
    const pending = compute({
      shifts,
      disputes: [{ ...dispute, status: 'PENDING' }],
    });

    expect(pending.members[0].net).toBe(-50_000);
    expect(pending.todo.pendingDisputeCount).toBe(1);
    expect(
      compute({ shifts, disputes: [{ ...dispute, status: 'ACCEPTED' }] })
        .members[0].net,
    ).toBe(0);
  });
});

describe('who is on the table', () => {
  it('lists every active CS, and others only when something counts for them', () => {
    const { members, todo } = compute({
      members: [
        { memberId: 'cs-1', memberName: 'Chloe', isListed: true },
        { memberId: 'left', memberName: 'Emma', isListed: false },
        { memberId: 'manager', memberName: 'Tom', isListed: false },
      ],
      memberInputs: {},
      items: [buildItem({ memberId: 'left' })],
    });

    expect(members.map((member) => member.memberId)).toEqual(['cs-1', 'left']);
    expect(todo.missingFhrtMemberIds).toEqual(['cs-1']);
  });
});

describe('resolveBonusConfig', () => {
  it('uses the nearest earlier month and lets a saved change win', () => {
    expect(resolveBonusConfig('2027-03', [])).toMatchObject({
      kpiBloy: 2,
      kpiMida: 5,
      kpiFraud: 5,
      upsellMaxAmount: 400_000,
    });
    expect(
      resolveBonusConfig('2027-03', [
        { month: '2027-01', patch: { kpiMida: 7 } },
        { month: '2027-04', patch: { kpiMida: 9 } },
      ]).kpiMida,
    ).toBe(7);
  });
});
