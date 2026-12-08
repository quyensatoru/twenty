import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_TIMESHEET_RECOMPUTE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_TIMESHEET_RECOMPUTE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readTimesheetMonth } from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { runMonthlyCompute } from './utils/run-monthly-compute.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type RecomputeBody = { month?: unknown };

// Refreshes every figure of the month from the segments and Crisp waits as they
// are now. A locked month is refused here so the manager hears why; the compute
// itself also skips locked rows.
const handler = async (
  event: RoutePayload<RecomputeBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const monthRequest = readTimesheetMonth(event.body?.month, null);

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    const { month } = monthRequest;
    const client = createAppClient();

    if (await isMonthLocked(client, month)) {
      return {
        success: false,
        error: 'This month is locked. Unlock it before recomputing.',
      };
    }

    const result = await runMonthlyCompute(client, month);

    // A month-wide action logs the month as its entity id.
    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'TIMESHEET_RECOMPUTE',
      entity: 'monthlyTimesheet',
      entityId: month,
      summary: `Recomputed the ${month} timesheet`,
      newValue: result,
    });

    return { success: true, month, ...result };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_TIMESHEET_RECOMPUTE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-timesheet-recompute',
  description: 'Route: recomputes the monthly timesheet of an unlocked month.',
  timeoutSeconds: 120,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_TIMESHEET_RECOMPUTE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
