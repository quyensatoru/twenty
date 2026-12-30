import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { SYNC_LEAD_HUB_ROUTE_PATH } from '../constants/route-paths';
import { SYNC_LEAD_HUB_MANUAL_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readLeadHubSettings } from '../utils/lead-hub-api';
import { kvLeadHubStateStore } from '../utils/lead-hub-state-store';
import { type OutreachClient } from '../utils/outreach-client';
import {
  EMPTY_LEAD_HUB_SYNC_STATE,
  syncLeadHub,
  type LeadHubSyncSummary,
} from '../utils/sync-lead-hub';

type SyncLeadHubBody = { fromScratch?: boolean };

// fromScratch re-reads everything, e.g. after the token moved to another
// division.
const handler = async (
  event: RoutePayload<SyncLeadHubBody>,
): Promise<
  | { success: true; summary: LeadHubSyncSummary }
  | { success: false; error: string }
> => {
  const settings = readLeadHubSettings();

  if (settings === null) {
    return { success: false, error: 'LEAD_HUB_API_TOKEN is not set.' };
  }

  if (event.body?.fromScratch === true) {
    await kvLeadHubStateStore.write(EMPTY_LEAD_HUB_SYNC_STATE);
  }

  const summary = await syncLeadHub({
    client: new CoreApiClient() as unknown as OutreachClient,
    settings,
    store: kvLeadHubStateStore,
  });

  return { success: true, summary };
};

export default defineLogicFunction({
  universalIdentifier: SYNC_LEAD_HUB_MANUAL_LOGIC_FUNCTION_UID,
  name: 'sync-lead-hub-manual',
  description: 'Route: runs the Lead Hub sync now.',
  timeoutSeconds: 600,
  httpRouteTriggerSettings: {
    path: SYNC_LEAD_HUB_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
