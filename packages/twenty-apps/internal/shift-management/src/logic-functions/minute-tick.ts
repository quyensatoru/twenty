import { defineLogicFunction } from 'twenty-sdk/define';

import { SHIFT_MINUTE_TICK_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { runMinuteTick } from './utils/run-minute-tick.util';

const handler = async () => {
  try {
    const result = await runMinuteTick(createAppClient(), new Date());

    return { success: result.errors.length === 0, ...result };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_MINUTE_TICK_LOGIC_FUNCTION_UID,
  name: 'cs-shift-minute-tick',
  description:
    'Cron: shift reminders and alerts, auto-close, absence and uncovered marking, Crisp wait alerts, registration reminders and digest, the weekly report, week generation and the monthly timesheet.',
  timeoutSeconds: 55,
  cronTriggerSettings: {
    pattern: '* * * * *',
  },
  handler,
});
