import { type BonusConfig } from './bonus-config';
import {
  type BonusDisputeStatus,
  type BonusItemKind,
  type BonusItemStatus,
} from './bonus-rows';

// The payout columns of the Summary sheet.
export type BonusColumn =
  | 'REVIEW'
  | 'FHRT'
  | 'UPSELL'
  | 'TESTIMONIAL'
  | 'BAD_REVIEW_HANDLING'
  | 'BAD_REVIEW'
  | 'VIOLATION';

export type BonusLineKind =
  | BonusItemKind
  | 'FIVE_STAR_REVIEW'
  | 'BAD_REVIEW'
  | 'REFUND'
  | 'TOP_FHRT'
  | 'LATE_CHECK_IN'
  | 'NO_CHECK_OUT';

export type BonusUnpaidReason =
  | 'KPI_NOT_MET'
  | 'NO_APP'
  | 'PENDING'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXEMPT'
  | 'DISPUTE_ACCEPTED';

export type BonusLineDispute = {
  status: BonusDisputeStatus;
  reason: string | null;
  reply: string | null;
};

export type BonusLine = {
  key: string;
  memberId: string;
  column: BonusColumn;
  kind: BonusLineKind;
  // YYYY-MM-DD, ICT.
  date: string | null;
  appName: string | null;
  label: string | null;
  url: string | null;
  note: string | null;
  // What the line is worth by its rule, and what is really counted.
  baseAmount: number;
  amount: number;
  unpaidReason: BonusUnpaidReason | null;
  rating: number | null;
  reviewLength: number | null;
  rank: number | null;
  lateMinutes: number | null;
  quantity: number | null;
  itemId: string | null;
  itemStatus: BonusItemStatus | null;
  dispute: BonusLineDispute | null;
};

export type BonusFhrtState = 'NOT_REQUIRED' | 'MISSING' | 'PASSED' | 'FAILED';

export type BonusKpiMiss = { appName: string; count: number; target: number };

export type BonusMemberSheet = {
  memberId: string;
  memberName: string | null;
  isBc: boolean;
  columns: Record<BonusColumn, number>;
  totalBonus: number;
  totalDeduction: number;
  net: number;
  midaSeconds: number | null;
  bloySeconds: number | null;
  averageSeconds: number | null;
  fhrtState: BonusFhrtState;
  isPolicyViolation: boolean;
  kpiMisses: BonusKpiMiss[];
};

export type BonusSnapshot = {
  config: BonusConfig;
  members: BonusMemberSheet[];
  lines: BonusLine[];
  // Amounts copied from the old sheet: never computed again, never reopened.
  isImported?: boolean;
};

export type BonusAbsentShift = {
  shiftId: string;
  memberId: string;
  date: string;
  label: string;
  // That shift's pay, null when its template has no hourly rate.
  suggestedAmount: number | null;
};

// What still blocks closing the month.
export type BonusTodo = {
  unassignedReviewCount: number;
  reviewWithoutAppCount: number;
  pendingItemCount: number;
  absentShifts: BonusAbsentShift[];
  missingFhrtMemberIds: string[];
  pendingDisputeCount: number;
};
