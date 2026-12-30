import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { RESCAN_OUTREACH_EMAILS_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type OutreachClient } from '../utils/outreach-client';
import { syncOutreachEmails } from '../utils/sync-outreach-emails';

const LOOKBACK_MS = 60 * 24 * 60 * 60 * 1000;

const handler = () =>
  syncOutreachEmails({
    client: new CoreApiClient() as unknown as OutreachClient,
    since: new Date(Date.now() - LOOKBACK_MS).toISOString(),
  });

// Catches emails sent before their partner or merchant was added to the CRM.
export default defineLogicFunction({
  universalIdentifier: RESCAN_OUTREACH_EMAILS_LOGIC_FUNCTION_UID,
  name: 'rescan-outreach-emails',
  description:
    'Daily: logs the last 60 days of email again for contacts added since.',
  timeoutSeconds: 600,
  cronTriggerSettings: { pattern: '30 2 * * *' },
  handler,
});
