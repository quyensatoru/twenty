import {
  SHIFT_ATTENDANCE_SOURCE_CRM_OPTION_UID,
  SHIFT_ATTENDANCE_SOURCE_MANUAL_OPTION_UID,
  SHIFT_ATTENDANCE_SOURCE_MATTERMOST_OPTION_UID,
} from './universal-identifiers';

export const SHIFT_ATTENDANCE_SOURCE_OPTIONS = [
  {
    id: SHIFT_ATTENDANCE_SOURCE_CRM_OPTION_UID,
    value: 'CRM',
    label: 'CRM',
    position: 0,
    color: 'blue',
  },
  {
    id: SHIFT_ATTENDANCE_SOURCE_MATTERMOST_OPTION_UID,
    value: 'MATTERMOST',
    label: 'Mattermost',
    position: 1,
    color: 'sky',
  },
  {
    id: SHIFT_ATTENDANCE_SOURCE_MANUAL_OPTION_UID,
    value: 'MANUAL',
    label: 'Manual',
    position: 2,
    color: 'orange',
  },
] as const;
