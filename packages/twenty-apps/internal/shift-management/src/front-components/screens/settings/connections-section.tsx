import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconCheck } from 'twenty-ui/icon';

import {
  CRM_BASE_URL_VARIABLE,
  MATTERMOST_BASE_URL_VARIABLE,
  MATTERMOST_BOT_TOKEN_VARIABLE,
  MATTERMOST_COMMAND_TOKEN_VARIABLE,
  MATTERMOST_CTV_CHANNEL_ID_VARIABLE,
} from '../../../constants/application-variable-names';
import { type ConnectionStatus } from '../../../utils/build-connection-status.util';
import { formatIctDateTime } from '../../../utils/format-ict-date-time.util';
import { ShiftTag, type ShiftTagTone } from '../../components/shift-tag';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  SETTINGS_MONO_STYLE,
  SettingsCard,
  SettingsSection,
} from './settings-layout';
import {
  type CrispSyncState,
  type MattermostState,
  MATTERMOST_VARIABLE_KEYS,
  type MattermostVariableKey,
  readCrispSyncState,
  readMattermostState,
} from './utils/connection-state.util';

type ConnectionsSectionProps = {
  connections: ConnectionStatus;
};

type ConnectionCardProps = {
  title: string;
  status: { label: string; tone: ShiftTagTone };
  children: ReactNode;
};

const ConnectionCard = ({ title, status, children }: ConnectionCardProps) => (
  <SettingsCard
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      padding: '14px 16px',
    }}
  >
    <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
      <span style={{ fontWeight: 600 }}>{title}</span>
      <div style={{ flex: 1 }} />
      <ShiftTag label={status.label} tone={status.tone} />
    </div>
    {children}
  </SettingsCard>
);

const DESCRIPTION_STYLE = {
  color: SHIFT_TOKENS.textSecondary,
  fontSize: 12,
  lineHeight: 1.45,
} as const;

const readCrispTone = (state: CrispSyncState): ShiftTagTone => {
  switch (state) {
    case 'SYNCING':
      return 'green';
    case 'DELAYED':
      return 'orange';
    case 'NOT_SYNCED':
    case 'NO_DATA':
      return 'gray';
  }
};

const readMattermostStatus = (
  state: MattermostState,
): { label: string; tone: ShiftTagTone } => {
  switch (state) {
    case 'CONNECTED':
      return { label: t('Connected'), tone: 'green' };
    case 'PARTIAL':
      return { label: t('Setup incomplete'), tone: 'orange' };
    case 'NOT_CONFIGURED':
      return { label: t('Not set up'), tone: 'gray' };
  }
};

const formatInstant = (instant: string | null): string =>
  instant === null ? t('never') : formatIctDateTime(new Date(instant));

const readMattermostVariableLabel = (key: MattermostVariableKey): string => {
  switch (key) {
    case 'mattermostBaseUrl':
      return t('Server address');
    case 'mattermostBotToken':
      return t('Bot token (sending)');
    case 'mattermostCtvChannel':
      return t('CTV group channel');
    case 'mattermostCommandToken':
      return t('!shift command token');
    case 'crmBaseUrl':
      return t('CRM links in messages');
  }
};

const MATTERMOST_VARIABLE_NAMES: Record<MattermostVariableKey, string> = {
  mattermostBaseUrl: MATTERMOST_BASE_URL_VARIABLE,
  mattermostBotToken: MATTERMOST_BOT_TOKEN_VARIABLE,
  mattermostCtvChannel: MATTERMOST_CTV_CHANNEL_ID_VARIABLE,
  mattermostCommandToken: MATTERMOST_COMMAND_TOKEN_VARIABLE,
  crmBaseUrl: CRM_BASE_URL_VARIABLE,
};

export const ConnectionsSection = ({
  connections,
}: ConnectionsSectionProps) => {
  const crispState = readCrispSyncState(connections, new Date());
  const crispTone = readCrispTone(crispState);
  const reviewsLabel = (() => {
    switch (crispState) {
      case 'SYNCING':
        return t('Syncing');
      case 'DELAYED':
        return t('Sync delayed');
      case 'NOT_SYNCED':
        return t('Not synced yet');
      case 'NO_DATA':
        return t('No Chatwoot data');
    }
  })();
  const crispLabel = crispState === 'SYNCING' ? t('Connected') : reviewsLabel;

  return (
    <SettingsSection title={t('Connections')}>
      <div
        style={{
          display: 'grid',
          gap: 12,
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        }}
      >
        <ConnectionCard
          title="Shopify App Store"
          status={{ label: reviewsLabel, tone: crispTone }}
        >
          <span style={DESCRIPTION_STYLE}>
            {t(
              'Reviews of the 4 listings are read from the Shopify review emails that reach Chatwoot, on every Chatwoot sync. Display only.',
            )}
          </span>
        </ConnectionCard>
        <ConnectionCard
          title="Chatwoot"
          status={{ label: crispLabel, tone: crispTone }}
        >
          <span style={DESCRIPTION_STYLE}>
            {t(
              '4 websites (one per app), read from the Chatwoot messages the Customer Support app stores, every 5 minutes. Measures reply time per shift and counts open conversations at check-out.',
            )}
          </span>
          <span style={DESCRIPTION_STYLE}>
            {t('Last sync: {time}', {
              time: formatInstant(connections.crispSyncedAt),
            })}
            <br />
            {t('Read up to: {time}', {
              time: formatInstant(connections.crispCursorAt),
            })}
            <br />
            {t('Newest Chatwoot message: {time}', {
              time: formatInstant(connections.lastCrispDataAt),
            })}
          </span>
        </ConnectionCard>
        <ConnectionCard
          title="Mattermost"
          status={readMattermostStatus(readMattermostState(connections))}
        >
          <span style={DESCRIPTION_STYLE}>
            {t(
              'Sends shift reminders to the CTV group. The command {command} keeps working and writes straight to the CRM.',
              { command: '!shift checkin [code]' },
            )}
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {MATTERMOST_VARIABLE_KEYS.map((key) => (
              <div
                key={key}
                style={{
                  alignItems: 'center',
                  display: 'flex',
                  fontSize: 12,
                  gap: 6,
                }}
              >
                <span
                  style={{
                    color: connections[key]
                      ? SHIFT_TOKENS.greenText
                      : SHIFT_TOKENS.textTertiary,
                    display: 'inline-flex',
                    width: 14,
                  }}
                >
                  {connections[key] ? <IconCheck size={12} /> : '–'}
                </span>
                <span style={{ flex: 1 }}>
                  {readMattermostVariableLabel(key)}{' '}
                  <span
                    style={{
                      ...SETTINGS_MONO_STYLE,
                      color: SHIFT_TOKENS.textTertiary,
                      fontSize: 11,
                    }}
                  >
                    {MATTERMOST_VARIABLE_NAMES[key]}
                  </span>
                </span>
                <span
                  style={{
                    color: connections[key]
                      ? SHIFT_TOKENS.greenText
                      : SHIFT_TOKENS.orange,
                  }}
                >
                  {connections[key] ? t('Set') : t('Not set')}
                </span>
              </div>
            ))}
          </div>
          <span
            style={{ ...DESCRIPTION_STYLE, color: SHIFT_TOKENS.textTertiary }}
          >
            {t(
              'Values are app variables a workspace admin sets; they are never shown here.',
            )}
          </span>
        </ConnectionCard>
      </div>
    </SettingsSection>
  );
};
