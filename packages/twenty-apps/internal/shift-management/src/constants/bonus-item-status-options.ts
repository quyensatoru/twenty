import {
  BONUS_ITEM_STATUS_APPROVED_OPTION_UID,
  BONUS_ITEM_STATUS_CANCELLED_OPTION_UID,
  BONUS_ITEM_STATUS_PENDING_OPTION_UID,
  BONUS_ITEM_STATUS_REJECTED_OPTION_UID,
} from './universal-identifiers';

export const BONUS_ITEM_STATUS_OPTIONS = [
  {
    id: BONUS_ITEM_STATUS_PENDING_OPTION_UID,
    value: 'PENDING',
    label: 'Pending',
    position: 0,
    color: 'yellow',
  },
  {
    id: BONUS_ITEM_STATUS_APPROVED_OPTION_UID,
    value: 'APPROVED',
    label: 'Approved',
    position: 1,
    color: 'green',
  },
  {
    id: BONUS_ITEM_STATUS_REJECTED_OPTION_UID,
    value: 'REJECTED',
    label: 'Not eligible',
    position: 2,
    color: 'red',
  },
  {
    id: BONUS_ITEM_STATUS_CANCELLED_OPTION_UID,
    value: 'CANCELLED',
    label: 'Cancelled or uninstalled',
    position: 3,
    color: 'gray',
  },
] as const;
