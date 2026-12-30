import { CoreApiClient } from 'twenty-client-sdk/core';
import {
  defineLogicFunction,
  type ObjectRecordUpdateEvent,
} from 'twenty-sdk/define';
import { type DatabaseEventBatchPayload } from 'twenty-sdk/logic-function';

import { STAMP_DEAL_CONVERTED_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { executeWithRetry } from '../utils/execute-with-retry';
import { type OutreachClient } from '../utils/outreach-client';
import { planDateStamp } from '../utils/plan-date-stamp';

type DealRow = { stage?: string | null; convertedAt?: string | null };

const handler = async (
  batch: DatabaseEventBatchPayload<ObjectRecordUpdateEvent<DealRow>>,
): Promise<{ stamped: number }> => {
  const client = new CoreApiClient() as unknown as OutreachClient;
  let stamped = 0;

  for (const { recordId, properties } of batch.events) {
    const convertedAt = planDateStamp({
      isReached: properties.after.stage === 'CONVERTED',
      stampedAt: properties.after.convertedAt,
      now: new Date().toISOString(),
    });

    if (convertedAt === undefined) {
      continue;
    }

    await executeWithRetry(() =>
      client.mutation({
        updateUpsellDeal: {
          __args: { id: recordId, data: { convertedAt } },
          id: true,
        },
      }),
    );
    stamped += 1;
  }

  return { stamped };
};

export default defineLogicFunction({
  universalIdentifier: STAMP_DEAL_CONVERTED_LOGIC_FUNCTION_UID,
  name: 'stamp-deal-converted',
  description:
    'Dates a deal when it reaches Converted and clears the date if it moves back.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: {
    eventName: 'upsellDeal.updated',
    updatedFields: ['stage'],
    batchMode: true,
  },
  handler,
});
