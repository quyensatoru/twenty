import { type AppReviewRow } from './app-review-row';
import { type BonusConfig } from './bonus-config';
import { type BonusItemRow } from './bonus-rows';
import {
  type BonusLine,
  type BonusMemberSheet,
  type BonusTodo,
} from './bonus-sheet';

export type BonusReviewView = Omit<
  AppReviewRow,
  'crispMessageId' | 'lastEmailAt' | 'externalId'
> & {
  // The ICT day the review counts on.
  bonusDate: string;
  // The one CS its text names, offered as a first pick.
  suggestedMemberId: string | null;
};

export type BonusBadReviewOption = {
  id: string;
  appName: string | null;
  storeName: string | null;
  shopDomain: string | null;
  rating: number | null;
  originalRating: number | null;
  publishedAt: string | null;
};

export type BonusPerson = { memberId: string; memberName: string | null };

// GET /cs-shift/bonus
export type BonusScreenOverview = {
  month: string;
  currentMemberId: string;
  canManage: boolean;
  hasMonthEnded: boolean;
  closedAt: string | null;
  isImported: boolean;
  config: BonusConfig;
  // The caller's own only for a CS.
  members: BonusMemberSheet[];
  lines: BonusLine[];
  items: BonusItemRow[];
  // Reviews that came back to 5★ or arrived after the month was closed are
  // counted here too, so a manager sees a closed month that is out of date.
  todo: BonusTodo | null;
  reviews: BonusReviewView[];
  people: BonusPerson[];
  badReviewOptions: BonusBadReviewOption[];
};
