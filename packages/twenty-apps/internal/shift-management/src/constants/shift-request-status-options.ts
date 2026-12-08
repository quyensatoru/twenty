import {
  SHIFT_REQUEST_STATUS_APPROVED_OPTION_UID,
  SHIFT_REQUEST_STATUS_CANCELLED_OPTION_UID,
  SHIFT_REQUEST_STATUS_OPEN_FOR_COVER_OPTION_UID,
  SHIFT_REQUEST_STATUS_PENDING_OPTION_UID,
  SHIFT_REQUEST_STATUS_REJECTED_OPTION_UID,
} from './universal-identifiers';

export const SHIFT_REQUEST_STATUS_OPTIONS = [
  {
    id: SHIFT_REQUEST_STATUS_PENDING_OPTION_UID,
    value: 'PENDING',
    label: 'Awaiting approval',
    position: 0,
    color: 'yellow',
  },
  {
    id: SHIFT_REQUEST_STATUS_OPEN_FOR_COVER_OPTION_UID,
    value: 'OPEN_FOR_COVER',
    label: 'Open for cover',
    position: 1,
    color: 'purple',
  },
  {
    id: SHIFT_REQUEST_STATUS_APPROVED_OPTION_UID,
    value: 'APPROVED',
    label: 'Approved',
    position: 2,
    color: 'green',
  },
  {
    id: SHIFT_REQUEST_STATUS_REJECTED_OPTION_UID,
    value: 'REJECTED',
    label: 'Rejected',
    position: 3,
    color: 'red',
  },
  {
    id: SHIFT_REQUEST_STATUS_CANCELLED_OPTION_UID,
    value: 'CANCELLED',
    label: 'Cancelled',
    position: 4,
    color: 'gray',
  },
] as const;
