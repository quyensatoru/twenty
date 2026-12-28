// VND amounts are positive here, deductions included; the calculator signs them.
export type BonusConfigAmounts = {
  reviewShortAmount: number;
  reviewMediumAmount: number;
  reviewLongAmount: number;
  bcReviewAmount: number;
  topFhrtFirstAmount: number;
  topFhrtSecondAmount: number;
  topFhrtThirdAmount: number;
  upsellPerDollarAmount: number;
  upsellMaxAmount: number;
  testimonialAmount: number;
  badReviewHandlingAmount: number;
  fourStarDeduction: number;
  threeStarDeduction: number;
  twoStarDeduction: number;
  oneStarDeduction: number;
  processViolationDeduction: number;
  attendanceViolationDeduction: number;
};

// Null: the app has no KPI that month, so its reviews are paid in full.
export type BonusConfigKpis = {
  kpiBloy: number | null;
  kpiMida: number | null;
  kpiFraud: number | null;
};

export type BonusConfig = BonusConfigAmounts &
  BonusConfigKpis & {
    // workspaceMember ids paid the flat BC rate.
    bcMemberIds: string[];
  };

export type BonusConfigPatch = Partial<BonusConfig>;
