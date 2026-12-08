import { describe, expect, it } from 'vitest';

import {
  readCrispSyncState,
  readMattermostState,
} from '../connection-state.util';

const NOW = new Date('2026-12-07T05:00:00.000Z');

describe('readCrispSyncState', () => {
  it('says there is no Crisp data before reading anything else', () => {
    expect(
      readCrispSyncState(
        { lastCrispDataAt: null, crispSyncedAt: '2026-12-07T04:59:00.000Z' },
        NOW,
      ),
    ).toBe('NO_DATA');
  });

  it('says never synced when the cron has not finished a run', () => {
    expect(
      readCrispSyncState(
        { lastCrispDataAt: '2026-12-07T04:00:00.000Z', crispSyncedAt: null },
        NOW,
      ),
    ).toBe('NOT_SYNCED');
  });

  it('is syncing within 15 minutes of the last run and delayed after', () => {
    const lastCrispDataAt = '2026-12-07T04:00:00.000Z';

    expect(
      readCrispSyncState(
        { lastCrispDataAt, crispSyncedAt: '2026-12-07T04:45:00.000Z' },
        NOW,
      ),
    ).toBe('SYNCING');
    expect(
      readCrispSyncState(
        { lastCrispDataAt, crispSyncedAt: '2026-12-07T04:44:59.000Z' },
        NOW,
      ),
    ).toBe('DELAYED');
  });
});

describe('readMattermostState', () => {
  const ALL_SET = {
    mattermostBaseUrl: true,
    mattermostBotToken: true,
    mattermostCtvChannel: true,
    mattermostCommandToken: true,
    crmBaseUrl: true,
  };

  it('is connected only when every variable is set', () => {
    expect(readMattermostState(ALL_SET)).toBe('CONNECTED');
    expect(readMattermostState({ ...ALL_SET, crmBaseUrl: false })).toBe(
      'PARTIAL',
    );
  });

  it('is not configured when none is set', () => {
    expect(
      readMattermostState({
        mattermostBaseUrl: false,
        mattermostBotToken: false,
        mattermostCtvChannel: false,
        mattermostCommandToken: false,
        crmBaseUrl: false,
      }),
    ).toBe('NOT_CONFIGURED');
  });
});
