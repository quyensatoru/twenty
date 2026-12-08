import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_TIMESHEET_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_TIMESHEET_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readLateCancelLostMinutes } from '../utils/compute-monthly-timesheet.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import {
  getPreviousIctMonth,
  hasMonthEnded,
  readTimesheetMonth,
} from '../utils/timesheet-month.util';
import {
  getTimesheetConfirmClosesAt,
  isTimesheetConfirmable,
  isTimesheetConfirmationOpen,
  isTimesheetReopened,
} from '../utils/timesheet-confirmation.util';
import {
  countConfirmations,
  pickRowPerMember,
  sumTimesheetValues,
  toTimesheetRowViews,
} from '../utils/timesheet-rows.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { listMonthShifts } from './utils/list-month-shifts.util';
import { listMonthTimesheets } from './utils/list-month-timesheets.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type QueryParameters = Record<string, string | undefined>;

const readLatest = (values: (string | null)[]): string | null =>
  values.reduce<string | null>(
    (latest, value) =>
      value !== null && (latest === null || value > latest) ? value : latest,
    null,
  );

// One month of the team's timesheet (a CS only gets their own row), with the
// state the screen needs: lock, the confirmation deadline, the confirmation
// counts. `memberId` adds that member's segments for the per-shift detail.
const handler = async (
  event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const now = new Date();
    const query: QueryParameters = event.queryStringParameters ?? {};
    const monthRequest = readTimesheetMonth(
      query.month,
      getPreviousIctMonth(now),
    );

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    const { month } = monthRequest;
    const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
    const detailMemberId =
      typeof query.memberId === 'string' && query.memberId !== ''
        ? query.memberId
        : null;

    if (
      detailMemberId !== null &&
      !isManager &&
      detailMemberId !== access.workspaceMemberId
    ) {
      return forbidden('You do not have permission to do this.');
    }

    const client = createAppClient();
    const monthRows = await listMonthTimesheets(client, month);
    const visibleRows = pickRowPerMember(monthRows).filter(
      (row) => isManager || row.memberId === access.workspaceMemberId,
    );
    const memberNameById = await fetchMemberNames(
      client,
      visibleRows.map((row) => row.memberId),
    );
    const rows = toTimesheetRowViews(visibleRows, memberNameById);
    const detailShifts =
      detailMemberId === null
        ? null
        : await listMonthShifts({ client, month, memberId: detailMemberId });

    return {
      success: true,
      month,
      isLocked: monthRows.some((row) => row.lockedAt !== null),
      lockedAt: readLatest(monthRows.map((row) => row.lockedAt)),
      computedAt: readLatest(monthRows.map((row) => row.computedAt)),
      hasMonthEnded: hasMonthEnded(month, now),
      isConfirmationOpen: isTimesheetConfirmationOpen(month, now),
      confirmClosesAt: getTimesheetConfirmClosesAt(month).toISOString(),
      memberCount: rows.length,
      confirmationCounts: countConfirmations(rows),
      totals: sumTimesheetValues(rows),
      rows: rows.map((row) => ({
        ...row,
        isOwnRow: row.memberId === access.workspaceMemberId,
        // Per row, unlike the month's flag above: a row a manager reopened
        // stays answerable after the deadline.
        isConfirmationOpen: isTimesheetConfirmable({ month, row, now }),
        isReopened: isTimesheetReopened(row),
        isBeforeConfirmation: !hasMonthEnded(month, now),
      })),
      ...(detailShifts === null
        ? {}
        : {
            detail: {
              memberId: detailMemberId,
              shifts: detailShifts.map((shift) => ({
                ...shift,
                lostMinutes: shift.isLateCancel
                  ? readLateCancelLostMinutes(shift)
                  : 0,
              })),
            },
          }),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_TIMESHEET_LOGIC_FUNCTION_UID,
  name: 'cs-shift-timesheet',
  description:
    "Route: one month of the monthly timesheet (a CS only gets their own row), with lock and confirmation state; with a member id, that member's segments.",
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_TIMESHEET_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
