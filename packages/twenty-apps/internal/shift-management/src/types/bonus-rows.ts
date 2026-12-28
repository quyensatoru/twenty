import { type BonusConfigPatch } from './bonus-config';
import { type BonusSnapshot } from './bonus-sheet';

export type BonusItemKind =
  | 'UPSELL'
  | 'TESTIMONIAL'
  | 'BAD_REVIEW_DELETED'
  | 'BAD_REVIEW_UPDATED'
  | 'NOT_RESOLVED'
  | 'NOT_FOLLOWED_UP'
  | 'NO_REPLY'
  | 'ABSENCE';

export type BonusItemStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type BonusItemRow = {
  id: string;
  kind: BonusItemKind;
  status: BonusItemStatus;
  memberId: string | null;
  occurredOn: string | null;
  appName: string | null;
  shopDomain: string | null;
  chatUrl: string | null;
  note: string | null;
  oldPlanPrice: number | null;
  newPlanPrice: number | null;
  trialEndsOn: string | null;
  reviewId: string | null;
  shiftId: string | null;
  quantity: number;
  manualAmount: number | null;
  submittedById: string | null;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
};

export type BonusDisputeStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export type BonusDisputeRow = {
  id: string;
  lineKey: string;
  month: string | null;
  memberId: string | null;
  reason: string | null;
  status: BonusDisputeStatus;
  reply: string | null;
  resolvedById: string | null;
  resolvedAt: string | null;
};

// What a manager types for one member of a month.
export type BonusMemberInput = {
  midaSeconds: number | null;
  bloySeconds: number | null;
  isPolicyViolation: boolean;
};

export type BonusMonthRow = {
  id: string;
  month: string;
  configPatch: BonusConfigPatch | null;
  memberInputs: Record<string, BonusMemberInput> | null;
  snapshot: BonusSnapshot | null;
  closedAt: string | null;
  closedById: string | null;
};
