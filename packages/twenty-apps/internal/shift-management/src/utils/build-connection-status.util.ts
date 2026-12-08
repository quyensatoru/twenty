import {
  CRM_BASE_URL_VARIABLE,
  MATTERMOST_BASE_URL_VARIABLE,
  MATTERMOST_BOT_TOKEN_VARIABLE,
  MATTERMOST_COMMAND_TOKEN_VARIABLE,
  MATTERMOST_CTV_CHANNEL_ID_VARIABLE,
} from '../constants/application-variable-names';

// Booleans only: the values include tokens and must never reach a response.
export type ConnectionStatus = {
  mattermostBaseUrl: boolean;
  mattermostBotToken: boolean;
  mattermostCtvChannel: boolean;
  mattermostCommandToken: boolean;
  crmBaseUrl: boolean;
  // Newest crispMessage.createdAt, shown as "last Crisp data".
  lastCrispDataAt: string | null;
  // The crisp-sync cron's last finished run and how far it has read.
  crispSyncedAt: string | null;
  crispCursorAt: string | null;
};

export const buildConnectionStatus = ({
  readVariable,
  lastCrispDataAt,
  crispSyncedAt,
  crispCursorAt,
}: {
  readVariable: (name: string) => string;
  lastCrispDataAt: string | null;
  crispSyncedAt: string | null;
  crispCursorAt: string | null;
}): ConnectionStatus => {
  const isSet = (name: string): boolean => readVariable(name).trim().length > 0;

  return {
    mattermostBaseUrl: isSet(MATTERMOST_BASE_URL_VARIABLE),
    mattermostBotToken: isSet(MATTERMOST_BOT_TOKEN_VARIABLE),
    mattermostCtvChannel: isSet(MATTERMOST_CTV_CHANNEL_ID_VARIABLE),
    mattermostCommandToken: isSet(MATTERMOST_COMMAND_TOKEN_VARIABLE),
    crmBaseUrl: isSet(CRM_BASE_URL_VARIABLE),
    lastCrispDataAt,
    crispSyncedAt,
    crispCursorAt,
  };
};
