import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_NOTIFICATIONS_MARK_READ_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_NOTIFICATIONS_MARK_READ_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { parseMarkReadInput } from '../utils/parse-mark-read-input.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { markNotificationsRead } from './utils/mark-notifications-read.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type MarkReadBody = { ids?: string[]; all?: boolean };

// A caller marks only their own rows; an id that is not theirs is ignored.
const handler = async (
  event: RoutePayload<MarkReadBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const input = parseMarkReadInput(event.body);

    if (!input.ok) {
      return { success: false, error: input.error };
    }

    const markedCount = await markNotificationsRead(createAppClient(), {
      memberId: access.workspaceMemberId,
      ids: input.ids,
      all: input.all,
    });

    return { success: true, markedCount };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_NOTIFICATIONS_MARK_READ_LOGIC_FUNCTION_UID,
  name: 'cs-shift-notifications-mark-read',
  description:
    "Route: marks some or all of the caller's notifications as read.",
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_NOTIFICATIONS_MARK_READ_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
