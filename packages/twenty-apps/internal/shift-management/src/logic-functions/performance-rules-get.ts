import { defineLogicFunction } from 'twenty-sdk/define';

import { PERFORMANCE_RULES_ROUTE_PATH } from '../constants/route-paths';
import { PERFORMANCE_RULES_GET_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type PerformanceRules } from '../types/performance';
import { buildPerformanceRules } from '../utils/build-performance-rules.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { getIctMonthValue } from '../utils/shift-calendar.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listBonusMonths } from './utils/list-bonus-months.util';
import { readShiftAccess } from './utils/read-shift-access.util';

const handler = async (
  _event: unknown,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const rows = await listBonusMonths(createAppClient());
    const rules: PerformanceRules = {
      ...buildPerformanceRules(
        getIctMonthValue(new Date()),
        rows.map((row) => ({ month: row.month, patch: row.configPatch ?? {} })),
      ),
      canManage: roleMeetsAccessLevel(access.role, 'MANAGE'),
    };

    return { success: true, ...rules };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: PERFORMANCE_RULES_GET_LOGIC_FUNCTION_UID,
  name: 'cs-performance-rules-get',
  description:
    'Route: the bonus and deduction amounts in use this month and the review KPI of every month.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: PERFORMANCE_RULES_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
