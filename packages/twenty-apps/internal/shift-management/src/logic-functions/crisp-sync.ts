import { defineLogicFunction } from 'twenty-sdk/define';

import { SHIFT_CRISP_SYNC_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { runCrispWaitSync } from './utils/run-crisp-wait-sync.util';

// A failed run keeps the cursor of its last saved batch; the next run reads on
// from there.
const handler = async () => {
  try {
    return {
      success: true,
      ...(await runCrispWaitSync(createAppClient(), new Date())),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_CRISP_SYNC_LOGIC_FUNCTION_UID,
  name: 'cs-shift-crisp-sync',
  description:
    'Cron: turns Crisp messages stored since the last run into reply waits attributed to the shift on duty, and stores the Shopify review emails among them.',
  timeoutSeconds: 240,
  cronTriggerSettings: {
    pattern: '*/5 * * * *',
  },
  handler,
});
