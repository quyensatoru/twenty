import { type ConnectionStatus } from '../../../../utils/build-connection-status.util';

export type CrispSyncState = 'NO_DATA' | 'NOT_SYNCED' | 'DELAYED' | 'SYNCING';

export type MattermostState = 'CONNECTED' | 'PARTIAL' | 'NOT_CONFIGURED';

// The crisp-sync cron runs every 5 minutes; three missed runs is a delay
// worth showing, one is noise.
const CRISP_SYNC_DELAY_MILLISECONDS = 15 * 60_000;

export const readCrispSyncState = (
  connections: Pick<ConnectionStatus, 'lastCrispDataAt' | 'crispSyncedAt'>,
  now: Date,
): CrispSyncState => {
  if (connections.lastCrispDataAt === null) {
    return 'NO_DATA';
  }

  if (connections.crispSyncedAt === null) {
    return 'NOT_SYNCED';
  }

  return now.getTime() - Date.parse(connections.crispSyncedAt) >
    CRISP_SYNC_DELAY_MILLISECONDS
    ? 'DELAYED'
    : 'SYNCING';
};

export const MATTERMOST_VARIABLE_KEYS = [
  'mattermostBaseUrl',
  'mattermostBotToken',
  'mattermostCtvChannel',
  'mattermostCommandToken',
  'crmBaseUrl',
] as const;

export type MattermostVariableKey = (typeof MATTERMOST_VARIABLE_KEYS)[number];

export const readMattermostState = (
  connections: Pick<ConnectionStatus, MattermostVariableKey>,
): MattermostState => {
  const setCount = MATTERMOST_VARIABLE_KEYS.filter(
    (key) => connections[key],
  ).length;

  if (setCount === MATTERMOST_VARIABLE_KEYS.length) {
    return 'CONNECTED';
  }

  return setCount === 0 ? 'NOT_CONFIGURED' : 'PARTIAL';
};
