import {
  SHIFT_REQUEST_TYPE_ATTENDANCE_FIX_OPTION_UID,
  SHIFT_REQUEST_TYPE_CLAIM_OPTION_UID,
  SHIFT_REQUEST_TYPE_LEAVE_OPTION_UID,
  SHIFT_REQUEST_TYPE_SWAP_OPTION_UID,
} from './universal-identifiers';

export const SHIFT_REQUEST_TYPE_OPTIONS = [
  {
    id: SHIFT_REQUEST_TYPE_LEAVE_OPTION_UID,
    value: 'LEAVE',
    label: 'Leave',
    position: 0,
    color: 'orange',
  },
  {
    id: SHIFT_REQUEST_TYPE_SWAP_OPTION_UID,
    value: 'SWAP',
    label: 'Swap',
    position: 1,
    color: 'blue',
  },
  {
    id: SHIFT_REQUEST_TYPE_ATTENDANCE_FIX_OPTION_UID,
    value: 'ATTENDANCE_FIX',
    label: 'Attendance fix',
    position: 2,
    color: 'purple',
  },
  {
    id: SHIFT_REQUEST_TYPE_CLAIM_OPTION_UID,
    value: 'CLAIM',
    label: 'Claim',
    position: 3,
    color: 'turquoise',
  },
] as const;
