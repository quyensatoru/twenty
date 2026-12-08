import {
  CRISP_RESPONSE_ENDED_BY_CLOSED_OPTION_UID,
  CRISP_RESPONSE_ENDED_BY_REPLY_OPTION_UID,
} from './universal-identifiers';

export const CRISP_RESPONSE_ENDED_BY_OPTIONS = [
  {
    id: CRISP_RESPONSE_ENDED_BY_REPLY_OPTION_UID,
    value: 'REPLY',
    label: 'Reply',
    position: 0,
    color: 'green',
  },
  {
    id: CRISP_RESPONSE_ENDED_BY_CLOSED_OPTION_UID,
    value: 'CLOSED',
    label: 'Closed',
    position: 1,
    color: 'gray',
  },
] as const;
