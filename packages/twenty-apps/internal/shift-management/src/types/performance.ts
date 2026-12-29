import { type BonusConfigAmounts, type BonusConfigKpis } from './bonus-config';

export type PerformanceKpiMonth = BonusConfigKpis & { month: string };

export type PerformanceReviewRate = {
  // Null: from the start.
  fromMonth: string | null;
  shortAmount: number;
  mediumAmount: number;
  longAmount: number;
};

// GET /cs-shift/performance/rules
export type PerformanceRules = {
  month: string;
  canManage: boolean;
  amounts: BonusConfigAmounts;
  // Newest first, from the first month that has a KPI.
  kpiMonths: PerformanceKpiMonth[];
  // Oldest first; one entry each time the amounts changed.
  reviewRates: PerformanceReviewRate[];
};

// One number per month, January first.
export type MonthlyCounts = number[];

export type ReviewCounts = {
  ratings: Record<string, MonthlyCounts>;
  short: MonthlyCounts;
  medium: MonthlyCounts;
  long: MonthlyCounts;
};

export type MemberReviewCounts = ReviewCounts & {
  // Null: reviews no CS was given yet, or that belong to no CS.
  memberId: string | null;
  memberName: string | null;
};

// GET /cs-shift/performance/reviews
export type PerformanceReviewStats = {
  year: number;
  app: string;
  // Every review whatever its stars.
  team: ReviewCounts;
  // short, medium and long count the 5★ reviews only.
  members: MemberReviewCounts[];
};

export type PerformanceFhrtEntry = {
  memberId: string;
  memberName: string | null;
  isBc: boolean;
  midaSeconds: number | null;
  bloySeconds: number | null;
  averageSeconds: number;
  // Null for a BC, who is not ranked.
  rank: number | null;
  // Null when the caller may not see this member's money.
  amount: number | null;
};

export type PerformanceFhrtMonth = {
  month: string;
  isClosed: boolean;
  entries: PerformanceFhrtEntry[];
};

// GET /cs-shift/performance/fhrt, newest month first.
export type PerformanceFhrt = {
  canManage: boolean;
  months: PerformanceFhrtMonth[];
};
