import { describe, expect, it } from 'vitest';

import { buildConnectionStatus } from '../build-connection-status.util';

const readFrom =
  (variables: Record<string, string>) =>
  (name: string): string =>
    variables[name] ?? '';

describe('buildConnectionStatus', () => {
  it('reports which variables are set', () => {
    expect(
      buildConnectionStatus({
        readVariable: readFrom({
          MATTERMOST_BASE_URL: 'https://chat.example.com',
          MATTERMOST_BOT_TOKEN: 'secret-bot-token',
          MATTERMOST_CTV_CHANNEL_ID: 'channel-1',
          MATTERMOST_COMMAND_TOKEN: 'secret-command-token',
          CRM_BASE_URL: 'https://crm.example.com',
        }),
        lastCrispDataAt: '2026-12-07T01:00:00.000Z',
        crispSyncedAt: '2026-12-07T01:05:00.000Z',
        crispCursorAt: '2026-12-07T01:00:00.000Z',
      }),
    ).toEqual({
      mattermostBaseUrl: true,
      mattermostBotToken: true,
      mattermostCtvChannel: true,
      mattermostCommandToken: true,
      crmBaseUrl: true,
      lastCrispDataAt: '2026-12-07T01:00:00.000Z',
      crispSyncedAt: '2026-12-07T01:05:00.000Z',
      crispCursorAt: '2026-12-07T01:00:00.000Z',
    });
  });

  it('reports an unset or blank variable as false and no Crisp data as null', () => {
    expect(
      buildConnectionStatus({
        readVariable: readFrom({ MATTERMOST_BASE_URL: '   ' }),
        lastCrispDataAt: null,
        crispSyncedAt: null,
        crispCursorAt: null,
      }),
    ).toEqual({
      mattermostBaseUrl: false,
      mattermostBotToken: false,
      mattermostCtvChannel: false,
      mattermostCommandToken: false,
      crmBaseUrl: false,
      lastCrispDataAt: null,
      crispSyncedAt: null,
      crispCursorAt: null,
    });
  });

  it('never carries a variable value', () => {
    const serialized = JSON.stringify(
      buildConnectionStatus({
        readVariable: readFrom({
          MATTERMOST_BASE_URL: 'https://chat.example.com',
          MATTERMOST_BOT_TOKEN: 'secret-bot-token',
          MATTERMOST_CTV_CHANNEL_ID: 'channel-1',
          MATTERMOST_COMMAND_TOKEN: 'secret-command-token',
          CRM_BASE_URL: 'https://crm.example.com',
        }),
        lastCrispDataAt: null,
        crispSyncedAt: null,
        crispCursorAt: null,
      }),
    );

    for (const value of [
      'chat.example.com',
      'secret-bot-token',
      'channel-1',
      'secret-command-token',
      'crm.example.com',
    ]) {
      expect(serialized).not.toContain(value);
    }
  });
});
