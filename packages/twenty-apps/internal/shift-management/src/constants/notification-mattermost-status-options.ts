import {
  NOTIFICATION_MATTERMOST_STATUS_FAILED_OPTION_UID,
  NOTIFICATION_MATTERMOST_STATUS_SENT_OPTION_UID,
  NOTIFICATION_MATTERMOST_STATUS_SKIPPED_OPTION_UID,
} from './universal-identifiers';

export const NOTIFICATION_MATTERMOST_STATUS_OPTIONS = [
  {
    id: NOTIFICATION_MATTERMOST_STATUS_SENT_OPTION_UID,
    value: 'SENT',
    label: 'Sent',
    position: 0,
    color: 'green',
  },
  {
    id: NOTIFICATION_MATTERMOST_STATUS_FAILED_OPTION_UID,
    value: 'FAILED',
    label: 'Failed',
    position: 1,
    color: 'red',
  },
  {
    id: NOTIFICATION_MATTERMOST_STATUS_SKIPPED_OPTION_UID,
    value: 'SKIPPED',
    label: 'Skipped',
    position: 2,
    color: 'gray',
  },
] as const;
