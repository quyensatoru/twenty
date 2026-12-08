import { defineLogicFunction } from 'twenty-sdk/define';

import { CS_SHIFT_NOTIFICATIONS_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_NOTIFICATIONS_LIST_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listBellNotifications } from './utils/list-bell-notifications.util';
import { readShiftAccess } from './utils/read-shift-access.util';

// The shell's bell: the caller's latest notifications and how many are unread.
const handler = async (
  _event: unknown,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    return {
      success: true,
      ...(await listBellNotifications(
        createAppClient(),
        access.workspaceMemberId,
      )),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_NOTIFICATIONS_LIST_LOGIC_FUNCTION_UID,
  name: 'cs-shift-notifications-list',
  description:
    "Route: the caller's latest 50 CS Shift notifications and the unread count.",
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_NOTIFICATIONS_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
