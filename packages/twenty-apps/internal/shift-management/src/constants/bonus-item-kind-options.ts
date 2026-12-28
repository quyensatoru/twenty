import {
  BONUS_ITEM_KIND_ABSENCE_OPTION_UID,
  BONUS_ITEM_KIND_BAD_REVIEW_DELETED_OPTION_UID,
  BONUS_ITEM_KIND_BAD_REVIEW_UPDATED_OPTION_UID,
  BONUS_ITEM_KIND_NOT_FOLLOWED_UP_OPTION_UID,
  BONUS_ITEM_KIND_NOT_RESOLVED_OPTION_UID,
  BONUS_ITEM_KIND_NO_REPLY_OPTION_UID,
  BONUS_ITEM_KIND_TESTIMONIAL_OPTION_UID,
  BONUS_ITEM_KIND_UPSELL_OPTION_UID,
} from './universal-identifiers';

export const BONUS_ITEM_KIND_OPTIONS = [
  {
    id: BONUS_ITEM_KIND_UPSELL_OPTION_UID,
    value: 'UPSELL',
    label: 'Upsell',
    position: 0,
    color: 'green',
  },
  {
    id: BONUS_ITEM_KIND_TESTIMONIAL_OPTION_UID,
    value: 'TESTIMONIAL',
    label: 'Testimonial video',
    position: 1,
    color: 'turquoise',
  },
  {
    id: BONUS_ITEM_KIND_BAD_REVIEW_DELETED_OPTION_UID,
    value: 'BAD_REVIEW_DELETED',
    label: 'Bad review deleted',
    position: 2,
    color: 'blue',
  },
  {
    id: BONUS_ITEM_KIND_BAD_REVIEW_UPDATED_OPTION_UID,
    value: 'BAD_REVIEW_UPDATED',
    label: 'Bad review raised to 5★',
    position: 3,
    color: 'sky',
  },
  {
    id: BONUS_ITEM_KIND_NOT_RESOLVED_OPTION_UID,
    value: 'NOT_RESOLVED',
    label: 'Chat not resolved',
    position: 4,
    color: 'orange',
  },
  {
    id: BONUS_ITEM_KIND_NOT_FOLLOWED_UP_OPTION_UID,
    value: 'NOT_FOLLOWED_UP',
    label: 'Customer not followed up',
    position: 5,
    color: 'orange',
  },
  {
    id: BONUS_ITEM_KIND_NO_REPLY_OPTION_UID,
    value: 'NO_REPLY',
    label: 'No reaction or reply',
    position: 6,
    color: 'orange',
  },
  {
    id: BONUS_ITEM_KIND_ABSENCE_OPTION_UID,
    value: 'ABSENCE',
    label: 'Unannounced absence',
    position: 7,
    color: 'red',
  },
] as const;
