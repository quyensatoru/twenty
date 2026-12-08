import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_TIMESHEET_RESOLVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_TIMESHEET_RESOLVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readTimesheetMonth } from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchTimesheetRow } from './utils/fetch-timesheet-row.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { computeMemberTimesheetValues } from './utils/run-monthly-compute.util';
import { updateTimesheetRow } from './utils/write-timesheet-row.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type ResolveBody = {
  month?: unknown;
  memberId?: unknown;
  resolutionNote?: unknown;
  recompute?: unknown;
  reopen?: unknown;
};

// Answers a dispute. By default the row reopens (PENDING, `reopenedAt` set) and
// the member gets a fresh confirm window whatever the day; `reopen: false`
// replies and leaves it DISPUTED. Adding hours means fixing the segments (an
// attendance edit, month unlocked) and passing `recompute`: no hour is typed
// into a row.
const handler = async (
  event: RoutePayload<ResolveBody>,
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

    if (typeof body.memberId !== 'string' || body.memberId.trim() === '') {
      return { success: false, error: 'memberId is required.' };
    }

    const resolutionNote =
      typeof body.resolutionNote === 'string' ? body.resolutionNote.trim() : '';

    if (resolutionNote === '') {
      return { success: false, error: 'Write a reply to the dispute.' };
    }

    const { month } = monthRequest;
    const { memberId } = body;
    const client = createAppClient();
    const row = await fetchTimesheetRow(client, month, memberId);

    if (row === null) {
      return {
        success: false,
        error: 'This person has no timesheet for this month.',
      };
    }

    if (row.confirmation !== 'DISPUTED') {
      return {
        success: false,
        error: 'Only a disputed timesheet can be resolved.',
      };
    }

    if (body.reopen !== undefined && typeof body.reopen !== 'boolean') {
      return { success: false, error: 'reopen must be true or false.' };
    }

    const isRecompute = body.recompute === true;
    // New figures need the member's answer again, so a recompute always
    // reopens; otherwise the manager picks, and a reply alone is the exception.
    const isReopen = isRecompute || body.reopen !== false;

    if (
      isRecompute &&
      (row.lockedAt !== null || (await isMonthLocked(client, month)))
    ) {
      return {
        success: false,
        error: 'Unlock the month before changing its figures.',
      };
    }

    const now = new Date();
    const patch = {
      resolutionNote,
      ...(isReopen
        ? { confirmation: 'PENDING', reopenedAt: now.toISOString() }
        : {}),
      ...(isRecompute
        ? {
            ...(await computeMemberTimesheetValues({
              client,
              month,
              memberId,
            })),
            computedAt: now.toISOString(),
          }
        : {}),
    };
    const updated = await updateTimesheetRow(client, row.id, patch);

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'TIMESHEET_RESOLVE',
      entity: 'monthlyTimesheet',
      entityId: row.id,
      summary: `Resolved the ${month} timesheet dispute${isRecompute ? ', recomputed it' : ''}${isReopen ? ' and reopened it for confirmation' : ' with a reply only'}`,
      oldValue: {
        confirmation: row.confirmation,
        resolutionNote: row.resolutionNote,
        ...(isRecompute ? { convertedMinutes: row.convertedMinutes } : {}),
      },
      newValue: {
        confirmation: isReopen ? 'PENDING' : row.confirmation,
        resolutionNote,
        ...(isReopen ? { reopenedAt: now.toISOString() } : {}),
        ...(isRecompute ? { convertedMinutes: updated.convertedMinutes } : {}),
      },
    });

    return {
      success: true,
      row: updated,
      recomputed: isRecompute,
      reopened: isReopen,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_TIMESHEET_RESOLVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-timesheet-resolve',
  description:
    'Route: a manager answers a disputed month, optionally recomputes it, and reopens it for confirmation.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_TIMESHEET_RESOLVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
