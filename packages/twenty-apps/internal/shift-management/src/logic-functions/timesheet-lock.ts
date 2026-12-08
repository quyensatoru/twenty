import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_TIMESHEET_LOCK_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_TIMESHEET_LOCK_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import {
  hasMonthEnded,
  readTimesheetMonth,
} from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listMonthTimesheets } from './utils/list-month-timesheets.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { updateTimesheetRow } from './utils/write-timesheet-row.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type LockBody = { month?: unknown; locked?: unknown };

// Locks or unlocks the whole month: every row gets the same `lockedAt`, which
// isMonthLocked reads. Repeating the call changes nothing.
const handler = async (
  event: RoutePayload<LockBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const monthRequest = readTimesheetMonth(body.month, null);

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    if (typeof body.locked !== 'boolean') {
      return { success: false, error: 'locked must be true or false.' };
    }

    const { month } = monthRequest;
    const { locked } = body;
    const now = new Date();
    const client = createAppClient();
    const rows = await listMonthTimesheets(client, month);

    if (rows.length === 0) {
      return {
        success: false,
        error: 'There is no timesheet for this month yet.',
      };
    }

    // Locking an unfinished month would freeze every attendance fix and
    // request inside it.
    if (locked && !hasMonthEnded(month, now)) {
      return {
        success: false,
        error: 'A month can only be locked after it has ended.',
      };
    }

    const rowsToChange = rows.filter(
      (row) => (row.lockedAt !== null) !== locked,
    );

    for (const row of rowsToChange) {
      await updateTimesheetRow(client, row.id, {
        lockedAt: locked ? now.toISOString() : null,
      });
    }

    if (rowsToChange.length > 0) {
      // A month-wide action logs the month as its entity id.
      await writeActivityLog(client, {
        actorMemberId: access.workspaceMemberId,
        action: locked ? 'TIMESHEET_LOCK' : 'TIMESHEET_UNLOCK',
        entity: 'monthlyTimesheet',
        entityId: month,
        summary: `${locked ? 'Locked' : 'Unlocked'} the ${month} timesheet`,
        oldValue: { isLocked: !locked },
        newValue: { isLocked: locked, rowCount: rowsToChange.length },
      });
    }

    return {
      success: true,
      month,
      isLocked: locked,
      changedRowCount: rowsToChange.length,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_TIMESHEET_LOCK_LOGIC_FUNCTION_UID,
  name: 'cs-shift-timesheet-lock',
  description:
    'Route: locks or unlocks the monthly timesheet of a finished month.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_TIMESHEET_LOCK_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
