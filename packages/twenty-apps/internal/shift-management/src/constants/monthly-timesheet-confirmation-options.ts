import {
  MONTHLY_TIMESHEET_CONFIRMATION_CONFIRMED_OPTION_UID,
  MONTHLY_TIMESHEET_CONFIRMATION_DISPUTED_OPTION_UID,
  MONTHLY_TIMESHEET_CONFIRMATION_PENDING_OPTION_UID,
} from './universal-identifiers';

export const MONTHLY_TIMESHEET_CONFIRMATION_OPTIONS = [
  {
    id: MONTHLY_TIMESHEET_CONFIRMATION_PENDING_OPTION_UID,
    value: 'PENDING',
    label: 'Awaiting confirmation',
    position: 0,
    color: 'yellow',
  },
  {
    id: MONTHLY_TIMESHEET_CONFIRMATION_CONFIRMED_OPTION_UID,
    value: 'CONFIRMED',
    label: 'Confirmed',
    position: 1,
    color: 'green',
  },
  {
    id: MONTHLY_TIMESHEET_CONFIRMATION_DISPUTED_OPTION_UID,
    value: 'DISPUTED',
    label: 'Disputed',
    position: 2,
    color: 'red',
  },
] as const;
