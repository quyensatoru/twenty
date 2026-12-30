import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { SYNC_LEAD_HUB_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readLeadHubSettings } from '../utils/lead-hub-api';
import { kvLeadHubStateStore } from '../utils/lead-hub-state-store';
import { type OutreachClient } from '../utils/outreach-client';
import { syncLeadHub } from '../utils/sync-lead-hub';

const handler = () =>
  syncLeadHub({
    client: new CoreApiClient() as unknown as OutreachClient,
    settings: readLeadHubSettings(),
    store: kvLeadHubStateStore,
  });

export default defineLogicFunction({
  universalIdentifier: SYNC_LEAD_HUB_LOGIC_FUNCTION_UID,
  name: 'sync-lead-hub',
  description:
    'Reads leads and calls changed in Lead Hub and writes them to the CRM.',
  timeoutSeconds: 600,
  cronTriggerSettings: { pattern: '*/10 * * * *' },
  handler,
});
