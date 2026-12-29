import { defineLogicFunction } from 'twenty-sdk/define';

import { CS_SHIFT_ME_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_ME_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { getShiftTabs } from '../utils/get-shift-tabs.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { resolvePerformancePagePath } from './utils/resolve-cs-shift-page-path.util';

// What the shell needs to start: the caller's role and tabs, plus the rules
// every screen reads. A caller with no role gets the 403, which the shell
// renders as its no-access screen.
const handler = async (
  _event: unknown,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const [settings, performancePagePath] = await Promise.all([
      readShiftSettings(createAppClient()),
      resolvePerformancePagePath(),
    ]);

    return {
      success: true,
      workspaceMemberId: access.workspaceMemberId,
      role: access.role,
      member: access.member,
      settings,
      // Bonus notifications still open CS Shift, which forwards them there.
      performancePagePath,
      tabs: getShiftTabs(access.role),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_ME_LOGIC_FUNCTION_UID,
  name: 'cs-shift-me',
  description:
    "Route: the caller's CS Shift role, tabs and the rules every screen reads.",
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_ME_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
