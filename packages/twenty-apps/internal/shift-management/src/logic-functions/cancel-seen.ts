import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_CANCEL_SEEN_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_CANCEL_SEEN_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShift } from './utils/fetch-shift.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { updateShift } from './utils/update-shift.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type CancelSeenBody = { shiftId?: unknown };

// "Đã xem" on a red late-cancel banner. The banner comes back by itself when
// a later shrink re-stamps cancelledAt past this moment.
const handler = async (
  event: RoutePayload<CancelSeenBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const shiftId = readRequestText((event.body ?? {}).shiftId);

    if (shiftId === null) {
      return { success: false, error: 'shiftId is required.' };
    }

    const client = createAppClient();
    const shift = await fetchShift(client, shiftId);

    if (shift === null) {
      return { success: false, error: 'Shift not found.' };
    }

    if (!shift.isLateCancel || shift.cancelledAt === null) {
      return {
        success: false,
        error: 'This shift has no late cancel to mark as seen.',
      };
    }

    const cancelSeenAt = new Date().toISOString();

    await updateShift(client, shift.id, { cancelSeenAt });
    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'CANCEL_SEEN',
      entity: 'shift',
      entityId: shift.id,
      summary: `Marked the late cancel of ${shift.templateCode ?? shift.name} ${shift.date} as seen`,
      oldValue: { cancelSeenAt: shift.cancelSeenAt },
      newValue: { cancelSeenAt },
    });

    return { success: true, shiftId: shift.id, cancelSeenAt };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_CANCEL_SEEN_LOGIC_FUNCTION_UID,
  name: 'cs-shift-cancel-seen',
  description:
    'Route: a manager marks a late-cancel banner as seen (sets cancelSeenAt).',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_CANCEL_SEEN_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
