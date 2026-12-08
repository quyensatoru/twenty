import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_TIMESHEET_CONFIRM_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_TIMESHEET_CONFIRM_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import {
  planTimesheetConfirmation,
  readConfirmationAction,
} from '../utils/timesheet-confirmation.util';
import { readTimesheetMonth } from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchTimesheetRow } from './utils/fetch-timesheet-row.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { updateTimesheetRow } from './utils/write-timesheet-row.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type ConfirmBody = {
  month?: unknown;
  action?: unknown;
  note?: unknown;
  memberId?: unknown;
};

// The caller answers for their own row only, whatever their role; the lock
// does not stop it, because the manager locks the figures first and the member
// answers after (spec 9).
const handler = async (
  event: RoutePayload<ConfirmBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const monthRequest = readTimesheetMonth(body.month, null);

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    const action = readConfirmationAction(body.action);

    if (action === null) {
      return { success: false, error: 'action must be CONFIRM or DISPUTE.' };
    }

    if (
      typeof body.memberId === 'string' &&
      body.memberId !== '' &&
      body.memberId !== access.workspaceMemberId
    ) {
      return forbidden('You do not have permission to do this.');
    }

    const { month } = monthRequest;
    const client = createAppClient();
    const row = await fetchTimesheetRow(
      client,
      month,
      access.workspaceMemberId,
    );

    if (row === null) {
      return { success: false, error: 'You have no timesheet for this month.' };
    }

    const outcome = planTimesheetConfirmation({
      month,
      row,
      action,
      note: typeof body.note === 'string' ? body.note : null,
      now: new Date(),
    });

    if (!outcome.ok) {
      return { success: false, error: outcome.error };
    }

    const updated = await updateTimesheetRow(client, row.id, outcome.patch);

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: action === 'CONFIRM' ? 'TIMESHEET_CONFIRM' : 'TIMESHEET_DISPUTE',
      entity: 'monthlyTimesheet',
      entityId: row.id,
      summary: `${action === 'CONFIRM' ? 'Confirmed' : 'Disputed'} the ${month} timesheet`,
      oldValue: {
        confirmation: row.confirmation,
        disputeNote: row.disputeNote,
      },
      newValue: outcome.patch,
    });

    return { success: true, row: updated };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_TIMESHEET_CONFIRM_LOGIC_FUNCTION_UID,
  name: 'cs-shift-timesheet-confirm',
  description:
    'Route: a member confirms or disputes (with a note) their own month, until day 3 of the next month or while a manager has it reopened.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_TIMESHEET_CONFIRM_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
