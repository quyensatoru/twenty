import { CoreApiClient } from 'twenty-client-sdk/core';
import {
  defineLogicFunction,
  type ObjectRecordCreateEvent,
} from 'twenty-sdk/define';
import { type DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { STAMP_DEAL_CONVERTED_ON_CREATE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { executeWithRetry } from '../utils/execute-with-retry';
import { type OutreachClient } from '../utils/outreach-client';

type DealRow = { stage?: string | null; convertedAt?: string | null };

const handler = async (
  event: DatabaseEventPayload<ObjectRecordCreateEvent<DealRow>>,
): Promise<{ stamped: number }> => {
  const record = event.properties.after;

  if (!(record.stage === 'CONVERTED') || record.convertedAt) {
    return { stamped: 0 };
  }

  await executeWithRetry(() =>
    (new CoreApiClient() as unknown as OutreachClient).mutation({
      updateUpsellDeal: {
        __args: {
          id: event.recordId,
          data: { convertedAt: new Date().toISOString() },
        },
        id: true,
      },
    }),
  );

  return { stamped: 1 };
};

export default defineLogicFunction({
  universalIdentifier: STAMP_DEAL_CONVERTED_ON_CREATE_LOGIC_FUNCTION_UID,
  name: 'stamp-deal-converted-on-create',
  description: 'Dates a deal that is created as Converted.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: { eventName: 'upsellDeal.created' },
  handler,
});
