import { CoreApiClient } from 'twenty-client-sdk/core';
import {
  defineLogicFunction,
  type ObjectRecordCreateEvent,
} from 'twenty-sdk/define';
import { type DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { STAMP_PARTNER_REGISTERED_ON_CREATE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { executeWithRetry } from '../utils/execute-with-retry';
import { type OutreachClient } from '../utils/outreach-client';

type PartnerRow = {
  isRegistered?: boolean | null;
  registeredAt?: string | null;
  importedAt?: string | null;
};

const handler = async (
  event: DatabaseEventPayload<ObjectRecordCreateEvent<PartnerRow>>,
): Promise<{ stamped: number }> => {
  const record = event.properties.after;

  if (
    !(record.isRegistered === true) ||
    record.registeredAt ||
    record.importedAt
  ) {
    return { stamped: 0 };
  }

  await executeWithRetry(() =>
    (new CoreApiClient() as unknown as OutreachClient).mutation({
      updateBdPartner: {
        __args: {
          id: event.recordId,
          data: { registeredAt: new Date().toISOString() },
        },
        id: true,
      },
    }),
  );

  return { stamped: 1 };
};

// Imported partners joined at some unknown earlier date: dating them today would
// count the whole sheet as this month's sign-ups.
export default defineLogicFunction({
  universalIdentifier: STAMP_PARTNER_REGISTERED_ON_CREATE_LOGIC_FUNCTION_UID,
  name: 'stamp-partner-registered-on-create',
  description: 'Dates a partner that is created as already in the program.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: { eventName: 'bdPartner.created' },
  handler,
});
