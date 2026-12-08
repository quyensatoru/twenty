import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_ATTENDANCE_EXPORT_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_ATTENDANCE_EXPORT_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { buildAttendanceCsv } from '../utils/build-attendance-csv.util';
import { matchesAttendanceFilter } from '../utils/filter-attendance-rows.util';
import { readAttendanceQuery } from '../utils/read-attendance-query.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { toAttendanceRowViews } from '../utils/to-attendance-row-views.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAttendanceRows } from './utils/list-attendance-rows.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type QueryParameters = Record<string, string | undefined>;

// The rows the table shows for the same query, as a CSV the manager can send
// on. A range with no row is an error, not an empty file.
const handler = async (
  event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const queryParameters: QueryParameters = event.queryStringParameters ?? {};
    const query = readAttendanceQuery(queryParameters, new Date());

    if (!query.ok) {
      return { success: false, error: query.error, values: query.values };
    }

    const client = createAppClient();
    const rows = (await listAttendanceRows({ client, query })).filter((row) =>
      matchesAttendanceFilter(row, query.filter),
    );

    if (rows.length === 0) {
      return {
        success: false,
        error: 'There is no attendance to export for this range.',
      };
    }

    const memberNameById = await fetchMemberNames(
      client,
      rows.map((row) => row.memberId),
    );

    return {
      success: true,
      fromDate: query.fromDate,
      toDate: query.toDate,
      filter: query.filter,
      fileName: `attendance-${query.fromDate}-${query.toDate}.csv`,
      csv: buildAttendanceCsv(toAttendanceRowViews(rows, memberNameById)),
      rowCount: rows.length,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_ATTENDANCE_EXPORT_LOGIC_FUNCTION_UID,
  name: 'cs-shift-attendance-export',
  description: 'Route: the attendance table of a date range as a CSV.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_ATTENDANCE_EXPORT_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
