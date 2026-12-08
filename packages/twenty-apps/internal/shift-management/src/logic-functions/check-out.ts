import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_CHECK_OUT_ROUTE_PATH } from '../constants/route-paths';
import { CHECK_OUT_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { canActOnShift } from '../utils/can-act-on-shift.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShift } from './utils/fetch-shift.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { performCheckOut } from './utils/perform-check-out.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type CheckOutBody = {
  shiftId?: unknown;
  handoverNote?: unknown;
  crispNotesConfirmed?: unknown;
};

// Only the shift owner punches; a manager fixes someone else's attendance
// through the attendance edit. The rules, the working minutes and the write
// live in performCheckOut, which the Mattermost command shares.
const handler = async (
  event: RoutePayload<CheckOutBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const { shiftId, handoverNote, crispNotesConfirmed } = event.body ?? {};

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

    return await performCheckOut(client, {
      shiftId,
      actor: access,
      source: 'CRM',
      crispNotesConfirmed: crispNotesConfirmed === true,
      handoverNote: typeof handoverNote === 'string' ? handoverNote : null,
    });
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: CHECK_OUT_LOGIC_FUNCTION_UID,
  name: 'check-out-shift',
  description: 'Route: checks a member out; computes payable minutes.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_CHECK_OUT_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
