import {
  SHIFT_STATUS_ABSENT_OPTION_UID,
  SHIFT_STATUS_AUTO_CLOSED_OPTION_UID,
  SHIFT_STATUS_CANCELLED_OPTION_UID,
  SHIFT_STATUS_COMPLETED_OPTION_UID,
  SHIFT_STATUS_IN_PROGRESS_OPTION_UID,
  SHIFT_STATUS_OPEN_OPTION_UID,
  SHIFT_STATUS_UNFILLED_OPTION_UID,
  SHIFT_STATUS_UPCOMING_OPTION_UID,
} from './universal-identifiers';

// OPEN needs a substitute; UNFILLED is an open segment past the cover deadline.
export const SHIFT_STATUS_OPTIONS = [
  {
    id: SHIFT_STATUS_UPCOMING_OPTION_UID,
    value: 'UPCOMING',
    label: 'Upcoming',
    position: 0,
    color: 'blue',
  },
  {
    id: SHIFT_STATUS_IN_PROGRESS_OPTION_UID,
    value: 'IN_PROGRESS',
    label: 'In progress',
    position: 1,
    color: 'yellow',
  },
  {
    id: SHIFT_STATUS_COMPLETED_OPTION_UID,
    value: 'COMPLETED',
    label: 'Completed',
    position: 2,
    color: 'green',
  },
  {
    id: SHIFT_STATUS_ABSENT_OPTION_UID,
    value: 'ABSENT',
    label: 'Absent',
    position: 3,
    color: 'orange',
  },
  {
    id: SHIFT_STATUS_AUTO_CLOSED_OPTION_UID,
    value: 'AUTO_CLOSED',
    label: 'Auto-closed',
    position: 4,
    color: 'gray',
  },
  {
    id: SHIFT_STATUS_CANCELLED_OPTION_UID,
    value: 'CANCELLED',
    label: 'Cancelled',
    position: 5,
    color: 'red',
  },
  {
    id: SHIFT_STATUS_OPEN_OPTION_UID,
    value: 'OPEN',
    label: 'Open',
    position: 6,
    color: 'purple',
  },
  {
    id: SHIFT_STATUS_UNFILLED_OPTION_UID,
    value: 'UNFILLED',
    label: 'Unfilled',
    position: 7,
    color: 'pink',
  },
] as const;
