import {
  SHIFT_MEMBER_ROLE_ADMIN_OPTION_UID,
  SHIFT_MEMBER_ROLE_CS_OPTION_UID,
  SHIFT_MEMBER_ROLE_MANAGER_OPTION_UID,
} from './universal-identifiers';

export const SHIFT_MEMBER_ROLE_OPTIONS = [
  {
    id: SHIFT_MEMBER_ROLE_ADMIN_OPTION_UID,
    value: 'ADMIN',
    label: 'Admin',
    position: 0,
    color: 'red',
  },
  {
    id: SHIFT_MEMBER_ROLE_MANAGER_OPTION_UID,
    value: 'MANAGER',
    label: 'Manager',
    position: 1,
    color: 'orange',
  },
  {
    id: SHIFT_MEMBER_ROLE_CS_OPTION_UID,
    value: 'CS',
    label: 'CS',
    position: 2,
    color: 'blue',
  },
] as const;
