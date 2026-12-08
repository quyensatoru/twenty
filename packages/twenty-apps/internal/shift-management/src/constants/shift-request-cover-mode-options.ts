import {
  SHIFT_REQUEST_COVER_MODE_ARRANGED_OPTION_UID,
  SHIFT_REQUEST_COVER_MODE_OPEN_TEAM_OPTION_UID,
} from './universal-identifiers';

export const SHIFT_REQUEST_COVER_MODE_OPTIONS = [
  {
    id: SHIFT_REQUEST_COVER_MODE_OPEN_TEAM_OPTION_UID,
    value: 'OPEN_TEAM',
    label: 'Open to the team',
    position: 0,
    color: 'blue',
  },
  {
    id: SHIFT_REQUEST_COVER_MODE_ARRANGED_OPTION_UID,
    value: 'ARRANGED',
    label: 'Arranged',
    position: 1,
    color: 'green',
  },
] as const;
