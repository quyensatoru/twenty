import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_CHECK_IN_ROUTE_PATH } from '../constants/route-paths';
import { CHECK_IN_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { canActOnShift } from '../utils/can-act-on-shift.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShift } from './utils/fetch-shift.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { performCheckIn } from './utils/perform-check-in.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type CheckInBody = { shiftId?: unknown };

// Only the shift owner punches; a manager fixes someone else's attendance
// through the attendance edit. The rules and the write live in
// performCheckIn, which the Mattermost command shares.
const handler = async (
  event: RoutePayload<CheckInBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const shiftId = event.body?.shiftId;

    if (typeof shiftId !== 'string' || shiftId.trim() === '') {
      return { success: false, error: 'shiftId is required.' };
    }

    const client = createAppClient();
    const shift = await fetchShift(client, shiftId);

    if (shift === null) {
      return { success: false, error: 'Shift not found.' };
    }

    if (!canActOnShift({ access, shiftMemberId: shift.memberId })) {
      return forbidden('You do not have permission to do this.');
    }

    return await performCheckIn(client, {
      shiftId,
      actor: access,
      source: 'CRM',
    });
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: CHECK_IN_LOGIC_FUNCTION_UID,
  name: 'check-in-shift',
  description: 'Route: checks a member in to a registered shift.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_CHECK_IN_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
