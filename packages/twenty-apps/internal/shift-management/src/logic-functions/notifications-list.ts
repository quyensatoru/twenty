import { defineLogicFunction } from 'twenty-sdk/define';

import { CS_SHIFT_NOTIFICATIONS_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_NOTIFICATIONS_LIST_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { mergeShiftSettings } from '../utils/merge-shift-settings.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShiftSettingRow } from './utils/fetch-shift-setting-row.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listBellNotifications } from './utils/list-bell-notifications.util';
import { listWaitingCustomers } from './utils/list-waiting-customers.util';
import { readShiftAccess } from './utils/read-shift-access.util';

// The shell's bell: the caller's latest notifications, how many are unread, and
// the customers waiting on Crisp right now.
const handler = async (
  _event: unknown,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const client = createAppClient();
    const [bell, waiting, settingRow] = await Promise.all([
      listBellNotifications(client, access.workspaceMemberId),
      listWaitingCustomers(client, new Date()),
      fetchShiftSettingRow(client),
    ]);
    const settings = mergeShiftSettings(settingRow);

    return {
      success: true,
      ...bell,
      waiting,
      thresholds: {
        slowReplyMinutes: settings.slowReplyMinutes,
        verySlowReplyMinutes: settings.verySlowReplyMinutes,
      },
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_NOTIFICATIONS_LIST_LOGIC_FUNCTION_UID,
  name: 'cs-shift-notifications-list',
  description:
    "Route: the caller's latest 50 CS Shift notifications, the unread count and the customers waiting on Crisp now.",
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_NOTIFICATIONS_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
