import { kv } from 'twenty-sdk/logic-function';

import {
  EMPTY_LEAD_HUB_SYNC_STATE,
  type LeadHubStateStore,
  type LeadHubSyncState,
} from './sync-lead-hub';

const LEAD_HUB_SYNC_STATE_KEY = 'lead-hub-sync-state';

export const kvLeadHubStateStore: LeadHubStateStore = {
  read: async () => {
    const stored = await kv.get<Partial<LeadHubSyncState>>(
      LEAD_HUB_SYNC_STATE_KEY,
    );

    return {
      leads: { ...EMPTY_LEAD_HUB_SYNC_STATE.leads, ...stored?.leads },
      calls: { ...EMPTY_LEAD_HUB_SYNC_STATE.calls, ...stored?.calls },
    };
  },
  write: (state) => kv.set(LEAD_HUB_SYNC_STATE_KEY, state),
};
