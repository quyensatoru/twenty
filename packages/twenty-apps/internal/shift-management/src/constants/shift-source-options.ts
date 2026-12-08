import {
  SHIFT_SOURCE_FIXED_OPTION_UID,
  SHIFT_SOURCE_MANAGER_OPTION_UID,
  SHIFT_SOURCE_OT_OPTION_UID,
  SHIFT_SOURCE_SELF_OPTION_UID,
  SHIFT_SOURCE_TAKEOVER_OPTION_UID,
} from './universal-identifiers';

export const SHIFT_SOURCE_OPTIONS = [
  {
    id: SHIFT_SOURCE_FIXED_OPTION_UID,
    value: 'FIXED',
    label: 'Fixed',
    position: 0,
    color: 'gray',
  },
  {
    id: SHIFT_SOURCE_SELF_OPTION_UID,
    value: 'SELF',
    label: 'Self',
    position: 1,
    color: 'blue',
  },
  {
    id: SHIFT_SOURCE_TAKEOVER_OPTION_UID,
    value: 'TAKEOVER',
    label: 'Takeover',
    position: 2,
    color: 'purple',
  },
  {
    id: SHIFT_SOURCE_MANAGER_OPTION_UID,
    value: 'MANAGER',
    label: 'Manager',
    position: 3,
    color: 'orange',
  },
  {
    id: SHIFT_SOURCE_OT_OPTION_UID,
    value: 'OT',
    label: 'Overtime',
    position: 4,
    color: 'turquoise',
  },
] as const;
