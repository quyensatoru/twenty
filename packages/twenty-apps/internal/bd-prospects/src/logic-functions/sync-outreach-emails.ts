import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { SYNC_OUTREACH_EMAILS_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type OutreachClient } from '../utils/outreach-client';
import { syncOutreachEmails } from '../utils/sync-outreach-emails';

const LOOKBACK_MS = 24 * 60 * 60 * 1000;

const handler = () =>
  syncOutreachEmails({
    client: new CoreApiClient() as unknown as OutreachClient,
    since: new Date(Date.now() - LOOKBACK_MS).toISOString(),
  });

// Reads by the time a message entered the CRM, so a mailbox connected today has
// its whole history logged. The day of overlap covers a worker outage.
export default defineLogicFunction({
  universalIdentifier: SYNC_OUTREACH_EMAILS_LOGIC_FUNCTION_UID,
  name: 'sync-outreach-emails',
  description:
    'Logs emails BD exchanged with partners and merchants, and their totals.',
  timeoutSeconds: 600,
  cronTriggerSettings: { pattern: '*/10 * * * *' },
  handler,
});
