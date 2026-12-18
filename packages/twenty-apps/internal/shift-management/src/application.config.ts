import { defineApplication } from 'twenty-sdk/define';

import {
  CRM_BASE_URL_VARIABLE,
  MATTERMOST_BASE_URL_VARIABLE,
  MATTERMOST_BOT_TOKEN_VARIABLE,
  MATTERMOST_COMMAND_TOKEN_VARIABLE,
  MATTERMOST_CTV_CHANNEL_ID_VARIABLE,
} from './constants/application-variable-names';
import {
  APPLICATION_UID,
  CRM_BASE_URL_VARIABLE_UID,
  MATTERMOST_BASE_URL_VARIABLE_UID,
  MATTERMOST_BOT_TOKEN_VARIABLE_UID,
  MATTERMOST_COMMAND_TOKEN_VARIABLE_UID,
  MATTERMOST_CTV_CHANNEL_ID_VARIABLE_UID,
} from './constants/universal-identifiers';

export default defineApplication({
  universalIdentifier: APPLICATION_UID,
  displayName: 'CS Shift',
  description:
    'Weekly shift registration, attendance, leave and takeover requests, Chatwoot reply speed per shift, the monthly timesheet and Mattermost notifications for the CS team.',
  applicationVariables: {
    [MATTERMOST_BASE_URL_VARIABLE]: {
      universalIdentifier: MATTERMOST_BASE_URL_VARIABLE_UID,
      label: 'Mattermost server URL',
      description:
        'For example https://chat.example.com, no trailing slash. Needed for every Mattermost message; empty turns Mattermost notifications off and the bell keeps working.',
      value: '',
    },
    [MATTERMOST_BOT_TOKEN_VARIABLE]: {
      universalIdentifier: MATTERMOST_BOT_TOKEN_VARIABLE_UID,
      label: 'Mattermost bot token',
      description:
        'Personal access token of the bot that posts shift reminders and alerts to members and the CTV channel. Empty turns Mattermost notifications off.',
      isSecret: true,
    },
    [MATTERMOST_CTV_CHANNEL_ID_VARIABLE]: {
      universalIdentifier: MATTERMOST_CTV_CHANNEL_ID_VARIABLE_UID,
      label: 'Mattermost CTV channel id',
      description:
        'Channel that receives the group posts, such as open takeover pieces. Empty skips the group posts only.',
      value: '',
    },
    [MATTERMOST_COMMAND_TOKEN_VARIABLE]: {
      universalIdentifier: MATTERMOST_COMMAND_TOKEN_VARIABLE_UID,
      label: 'Mattermost command token',
      description:
        'Token Mattermost sends with the !shift command. Empty turns the !shift command off.',
      isSecret: true,
    },
    [CRM_BASE_URL_VARIABLE]: {
      universalIdentifier: CRM_BASE_URL_VARIABLE_UID,
      label: 'CRM URL',
      description:
        'Origin of this CRM, for example https://crm.example.com, no trailing slash. Used for the deep links in Mattermost posts; empty sends posts without links.',
      value: '',
    },
  },
});
