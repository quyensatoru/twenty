import {
  UPSELL_ROUNDING_AMOUNT,
  UPSELL_TRIAL_DAYS_BY_APP,
} from '../constants/bonus-rules';
import { type BonusConfig } from '../types/bonus-config';
import { type BonusItemKind, type BonusItemRow } from '../types/bonus-rows';
import { addDaysToIsoDate } from './shift-calendar.util';

export const BONUS_ITEM_KINDS: readonly BonusItemKind[] = [
  'UPSELL',
  'TESTIMONIAL',
  'BAD_REVIEW_DELETED',
  'BAD_REVIEW_UPDATED',
];

export const VIOLATION_ITEM_KINDS: readonly BonusItemKind[] = [
  'NOT_RESOLVED',
  'NOT_FOLLOWED_UP',
  'NO_REPLY',
  'ABSENCE',
];

export const isViolationKind = (kind: BonusItemKind): boolean =>
  VIOLATION_ITEM_KINDS.includes(kind);

export const getTrialEndDate = (
  appName: string,
  trialStartsOn: string,
): string =>
  addDaysToIsoDate(trialStartsOn, UPSELL_TRIAL_DAYS_BY_APP[appName] ?? 0);

// An upsell is paid in the month the merchant passes trial.
export const getBonusItemDate = (
  item: Pick<BonusItemRow, 'kind' | 'occurredOn' | 'trialEndsOn'>,
): string | null =>
  item.kind === 'UPSELL' &&
  item.trialEndsOn !== null &&
  (item.occurredOn === null || item.trialEndsOn > item.occurredOn)
    ? item.trialEndsOn
    : item.occurredOn;

export const getBonusItemMonth = (
  item: Pick<BonusItemRow, 'kind' | 'occurredOn' | 'trialEndsOn'>,
): string | null => getBonusItemDate(item)?.slice(0, 7) ?? null;

export const computeUpsellAmount = ({
  oldPlanPrice,
  newPlanPrice,
  config,
  alreadyPaid = 0,
}: {
  oldPlanPrice: number | null;
  newPlanPrice: number | null;
  config: Pick<BonusConfig, 'upsellPerDollarAmount' | 'upsellMaxAmount'>;
  // The cap is per customer, so earlier upsells of the store count toward it.
  alreadyPaid?: number;
}): number => {
  // Cents keep 79.9 - 49.9 from landing just under the next 1,000.
  const cents = Math.round(
    Math.max(0, (newPlanPrice ?? 0) - (oldPlanPrice ?? 0)) * 100,
  );
  const amount =
    Math.floor(
      (cents * config.upsellPerDollarAmount) / 100 / UPSELL_ROUNDING_AMOUNT,
    ) * UPSELL_ROUNDING_AMOUNT;

  return Math.min(amount, Math.max(0, config.upsellMaxAmount - alreadyPaid));
};
