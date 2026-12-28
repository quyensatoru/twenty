import {
  BONUS_DISPUTE_STATUS_ACCEPTED_OPTION_UID,
  BONUS_DISPUTE_STATUS_PENDING_OPTION_UID,
  BONUS_DISPUTE_STATUS_REJECTED_OPTION_UID,
} from './universal-identifiers';

export const BONUS_DISPUTE_STATUS_OPTIONS = [
  {
    id: BONUS_DISPUTE_STATUS_PENDING_OPTION_UID,
    value: 'PENDING',
    label: 'Pending',
    position: 0,
    color: 'yellow',
  },
  {
    id: BONUS_DISPUTE_STATUS_ACCEPTED_OPTION_UID,
    value: 'ACCEPTED',
    label: 'Accepted',
    position: 1,
    color: 'green',
  },
  {
    id: BONUS_DISPUTE_STATUS_REJECTED_OPTION_UID,
    value: 'REJECTED',
    label: 'Rejected',
    position: 2,
    color: 'red',
  },
] as const;
