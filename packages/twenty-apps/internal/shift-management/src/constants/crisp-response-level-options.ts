import {
  CRISP_RESPONSE_LEVEL_OK_OPTION_UID,
  CRISP_RESPONSE_LEVEL_PENDING_OPTION_UID,
  CRISP_RESPONSE_LEVEL_SLOW_OPTION_UID,
  CRISP_RESPONSE_LEVEL_VERY_SLOW_OPTION_UID,
} from './universal-identifiers';

export const CRISP_RESPONSE_LEVEL_OPTIONS = [
  {
    id: CRISP_RESPONSE_LEVEL_PENDING_OPTION_UID,
    value: 'PENDING',
    label: 'Waiting',
    position: 0,
    color: 'yellow',
  },
  {
    id: CRISP_RESPONSE_LEVEL_OK_OPTION_UID,
    value: 'OK',
    label: 'OK',
    position: 1,
    color: 'green',
  },
  {
    id: CRISP_RESPONSE_LEVEL_SLOW_OPTION_UID,
    value: 'SLOW',
    label: 'Slow',
    position: 2,
    color: 'orange',
  },
  {
    id: CRISP_RESPONSE_LEVEL_VERY_SLOW_OPTION_UID,
    value: 'VERY_SLOW',
    label: 'Very slow',
    position: 3,
    color: 'red',
  },
] as const;
