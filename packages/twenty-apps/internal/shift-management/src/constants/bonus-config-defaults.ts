import { type BonusConfig, type BonusConfigPatch } from '../types/bonus-config';

// The Summary tab of the bonus sheet, with the upsell cap and the violation
// amounts Product confirmed on 2026-12-28.
export const BONUS_CONFIG_DEFAULTS: BonusConfig = {
  reviewShortAmount: 20_000,
  reviewMediumAmount: 50_000,
  reviewLongAmount: 100_000,
  bcReviewAmount: 200_000,
  topFhrtFirstAmount: 1_000_000,
  topFhrtSecondAmount: 500_000,
  topFhrtThirdAmount: 500_000,
  upsellPerDollarAmount: 6_000,
  upsellMaxAmount: 400_000,
  testimonialAmount: 300_000,
  badReviewHandlingAmount: 100_000,
  fourStarDeduction: 50_000,
  threeStarDeduction: 70_000,
  twoStarDeduction: 100_000,
  oneStarDeduction: 200_000,
  processViolationDeduction: 20_000,
  attendanceViolationDeduction: 50_000,
  kpiBloy: null,
  kpiMida: null,
  kpiFraud: null,
  bcMemberIds: [],
};

// Oldest first; each holds from its month until a later one changes it.
export const BONUS_CONFIG_MONTHLY_DEFAULTS: {
  month: string;
  patch: BonusConfigPatch;
}[] = [
  { month: '2026-09', patch: { kpiBloy: 4, kpiMida: 6, kpiFraud: 12 } },
  { month: '2026-10', patch: { kpiBloy: 4, kpiMida: 5, kpiFraud: 9 } },
  {
    month: '2026-11',
    patch: {
      kpiBloy: 2,
      kpiMida: 5,
      kpiFraud: 5,
      reviewMediumAmount: 80_000,
      reviewLongAmount: 150_000,
    },
  },
];
