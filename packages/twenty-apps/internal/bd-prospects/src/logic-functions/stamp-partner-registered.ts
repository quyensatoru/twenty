import { CoreApiClient } from 'twenty-client-sdk/core';
import {
  defineLogicFunction,
  type ObjectRecordUpdateEvent,
} from 'twenty-sdk/define';
import { type DatabaseEventBatchPayload } from 'twenty-sdk/logic-function';

import { STAMP_PARTNER_REGISTERED_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { executeWithRetry } from '../utils/execute-with-retry';
import { type OutreachClient } from '../utils/outreach-client';
import { planDateStamp } from '../utils/plan-date-stamp';

type PartnerRow = {
  isRegistered?: boolean | null;
  registeredAt?: string | null;
  importedAt?: string | null;
};

const handler = async (
  batch: DatabaseEventBatchPayload<ObjectRecordUpdateEvent<PartnerRow>>,
): Promise<{ stamped: number }> => {
  const client = new CoreApiClient() as unknown as OutreachClient;
  let stamped = 0;

  for (const { recordId, properties } of batch.events) {
    const registeredAt = planDateStamp({
      isReached: properties.after.isRegistered === true,
      stampedAt: properties.after.registeredAt,
      now: new Date().toISOString(),
    });

    if (registeredAt === undefined) {
      continue;
    }

    await executeWithRetry(() =>
      client.mutation({
        updateBdPartner: {
          __args: { id: recordId, data: { registeredAt } },
          id: true,
        },
      }),
    );
    stamped += 1;
  }

  return { stamped };
};

export default defineLogicFunction({
  universalIdentifier: STAMP_PARTNER_REGISTERED_LOGIC_FUNCTION_UID,
  name: 'stamp-partner-registered',
  description:
    'Dates a partner when it joins the program and clears the date if unticked.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: {
    eventName: 'bdPartner.updated',
    updatedFields: ['isRegistered'],
    batchMode: true,
  },
  handler,
});
