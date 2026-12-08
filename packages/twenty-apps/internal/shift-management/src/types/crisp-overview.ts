import { type buildCrispOverview } from '../utils/build-crisp-overview.util';

export type {
  CrispCellTone,
  CrispOverviewPerson,
  CrispOverviewShift,
  CrispWaitView,
} from '../utils/build-crisp-overview.util';

type CrispOverviewBody = ReturnType<typeof buildCrispOverview>;

export type CrispMemberSummary = CrispOverviewBody['members'][number];

export type CrispShiftGrid = NonNullable<CrispOverviewBody['shiftGrid']>;

export type CrispGridSlot = CrispShiftGrid['slots'][number];

export type CrispGridCell = CrispGridSlot['cells'][number];

export type CrispWaitingCustomer = CrispOverviewBody['waiting'][number];

// GET /cs-shift/crisp
export type CrispOverview = CrispOverviewBody & {
  period: 'WEEK' | 'MONTH';
  weekStart: string | null;
  weekEnd: string | null;
  month: string | null;
  app: string;
  canIgnore: boolean;
  thresholds: { slowReplyMinutes: number; verySlowReplyMinutes: number };
  crispSyncedAt: string | null;
};
