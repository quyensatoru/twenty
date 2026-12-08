import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_TIMESHEET_EXPORT_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_TIMESHEET_EXPORT_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { buildTimesheetCsv } from '../utils/build-timesheet-csv.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import {
  getPreviousIctMonth,
  readTimesheetMonth,
} from '../utils/timesheet-month.util';
import {
  pickRowPerMember,
  toTimesheetRowViews,
} from '../utils/timesheet-rows.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listMonthTimesheets } from './utils/list-month-timesheets.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type QueryParameters = Record<string, string | undefined>;

// The month as a CSV the manager sends to the PO and accounting. It works
// whatever the confirmation state: a row nobody answered exports as
// `Chưa xác nhận` (edge 22).
const handler = async (
  event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const query: QueryParameters = event.queryStringParameters ?? {};
    const monthRequest = readTimesheetMonth(
      query.month,
      getPreviousIctMonth(new Date()),
    );

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    const { month } = monthRequest;
    const client = createAppClient();
    const monthRows = await listMonthTimesheets(client, month);
    const rows = pickRowPerMember(monthRows);

    if (rows.length === 0) {
      return {
        success: false,
        error: 'There is no timesheet for this month yet.',
      };
    }

    const memberNameById = await fetchMemberNames(
      client,
      rows.map((row) => row.memberId),
    );

    return {
      success: true,
      month,
      fileName: `timesheet-${month}.csv`,
      csv: buildTimesheetCsv(toTimesheetRowViews(rows, memberNameById)),
      rowCount: rows.length,
      isLocked: monthRows.some((row) => row.lockedAt !== null),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_TIMESHEET_EXPORT_LOGIC_FUNCTION_UID,
  name: 'cs-shift-timesheet-export',
  description:
    'Route: the monthly timesheet as a CSV for the PO and accounting.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_TIMESHEET_EXPORT_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
