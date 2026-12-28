import { type BonusItemKind, type BonusItemRow } from '../types/bonus-rows';
import { BONUS_ITEM_KINDS, isViolationKind } from './bonus-item-rules.util';
import { isRealIsoDate } from './is-real-iso-date.util';

export type BonusItemBody = {
  id?: unknown;
  kind?: unknown;
  memberId?: unknown;
  occurredOn?: unknown;
  appName?: unknown;
  shopDomain?: unknown;
  chatUrl?: unknown;
  note?: unknown;
  oldPlanPrice?: unknown;
  newPlanPrice?: unknown;
  trialEndsOn?: unknown;
  reviewId?: unknown;
  shiftId?: unknown;
  quantity?: unknown;
  manualAmount?: unknown;
};

export type BonusItemData = Pick<
  BonusItemRow,
  | 'kind'
  | 'memberId'
  | 'occurredOn'
  | 'appName'
  | 'shopDomain'
  | 'chatUrl'
  | 'note'
  | 'oldPlanPrice'
  | 'newPlanPrice'
  | 'trialEndsOn'
  | 'reviewId'
  | 'shiftId'
  | 'quantity'
  | 'manualAmount'
>;

const MAX_QUANTITY = 100;

const readText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

const readAmount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null;

export const isWebUrl = (value: string): boolean =>
  /^https?:\/\/\S+$/i.test(value);

// "https://Store.myshopify.com/" and "store.myshopify.com" are one customer
// for the upsell cap.
export const normalizeShopDomain = (value: string | null): string | null =>
  value
    ?.toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '') ?? null;

export const validateBonusItemInput = ({
  body,
  canManage,
  actorMemberId,
  today,
}: {
  body: BonusItemBody;
  canManage: boolean;
  actorMemberId: string;
  today: string;
}): { ok: true; data: BonusItemData } | { ok: false; error: string } => {
  const fail = (error: string) => ({ ok: false as const, error });
  const kind = body.kind as BonusItemKind;
  const isViolation = isViolationKind(kind);

  if (!BONUS_ITEM_KINDS.includes(kind) && !isViolation) {
    return fail('Unknown kind of item.');
  }

  if (isViolation && !canManage) {
    return fail('Only a manager can log a violation.');
  }

  const memberId = canManage ? readText(body.memberId) : actorMemberId;

  if (memberId === null) {
    return fail('Choose a CS.');
  }

  if (!isRealIsoDate(body.occurredOn) || body.occurredOn > today) {
    return fail('Choose a date, today or earlier.');
  }

  const chatUrl = readText(body.chatUrl);

  if (chatUrl !== null && !isWebUrl(chatUrl)) {
    return fail('The chat link must start with http:// or https://.');
  }

  if (chatUrl === null && !canManage) {
    return fail('Add the chat link so a manager can check it.');
  }

  const data: BonusItemData = {
    kind,
    memberId,
    occurredOn: body.occurredOn,
    appName: readText(body.appName),
    shopDomain: normalizeShopDomain(readText(body.shopDomain)),
    chatUrl,
    note: readText(body.note),
    oldPlanPrice: null,
    newPlanPrice: null,
    trialEndsOn: null,
    reviewId: null,
    shiftId: null,
    quantity: 1,
    manualAmount: null,
  };

  switch (kind) {
    case 'UPSELL': {
      const oldPlanPrice = readAmount(body.oldPlanPrice);
      const newPlanPrice = readAmount(body.newPlanPrice);
      const trialEndsOn = body.trialEndsOn ?? null;

      if (data.shopDomain === null) {
        return fail('Enter the store domain.');
      }

      if (
        oldPlanPrice === null ||
        newPlanPrice === null ||
        newPlanPrice <= oldPlanPrice
      ) {
        return fail('The new plan must cost more than the old one.');
      }

      if (trialEndsOn !== null && !isRealIsoDate(trialEndsOn)) {
        return fail('The trial end date is not valid.');
      }

      return {
        ok: true,
        data: { ...data, oldPlanPrice, newPlanPrice, trialEndsOn },
      };
    }
    case 'TESTIMONIAL':
      return data.shopDomain === null
        ? fail('Enter the store domain.')
        : { ok: true, data };
    case 'BAD_REVIEW_DELETED':
    case 'BAD_REVIEW_UPDATED': {
      const reviewId = readText(body.reviewId);

      return reviewId === null
        ? fail('Choose the bad review.')
        : { ok: true, data: { ...data, reviewId } };
    }
    case 'ABSENCE': {
      const manualAmount = readAmount(body.manualAmount);

      return manualAmount === null || manualAmount === 0
        ? fail('Enter the pay of the missed shift.')
        : {
            ok: true,
            data: { ...data, manualAmount, shiftId: readText(body.shiftId) },
          };
    }
    default: {
      const quantity = body.quantity ?? 1;

      return typeof quantity !== 'number' ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > MAX_QUANTITY
        ? fail('The number of times must be a whole number from 1.')
        : { ok: true, data: { ...data, quantity } };
    }
  }
};
