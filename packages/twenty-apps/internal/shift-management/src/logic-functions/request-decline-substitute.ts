import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_REQUEST_DECLINE_SUBSTITUTE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REQUEST_DECLINE_SUBSTITUTE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { planSubstituteDecline } from '../utils/plan-request-withdrawal.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readLandedApproval } from '../utils/read-landed-approval.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { applyRequestPlan } from './utils/apply-request-plan.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchShiftRequest } from './utils/fetch-shift-request.util';
import { fetchShift } from './utils/fetch-shift.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { loadSegmentState } from './utils/load-segment-state.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';

type DeclineBody = { requestId?: unknown };

// Edge 13: the member a leave named as substitute says no; the leave goes
// back to "Mở cho cả team nhận" and the team is asked.
const handler = async (
  event: RoutePayload<DeclineBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const requestId = readRequestText((event.body ?? {}).requestId);

    if (requestId === null) {
      return { success: false, error: 'requestId is required.' };
    }

    const client = createAppClient();
    const request = await fetchShiftRequest(client, requestId);

    if (request === null) {
      return { success: false, error: 'Request not found.' };
    }

    if (
      request.requestType !== 'LEAVE' ||
      request.substituteMemberId !== access.workspaceMemberId
    ) {
      return forbidden('You do not have permission to do this.');
    }

    if (request.status !== 'PENDING') {
      return {
        success: false,
        error: 'This request has already been decided.',
      };
    }

    const shift =
      request.shiftId === null
        ? null
        : await fetchShift(client, request.shiftId);

    if (shift === null) {
      return { success: false, error: 'Shift not found.' };
    }

    const [state, settings, names] = await Promise.all([
      loadSegmentState({ client, fromDate: shift.date, toDate: shift.date }),
      readShiftSettings(client),
      fetchMemberNames(client, [access.workspaceMemberId]),
    ]);

    // The hours may already be the substitute's: the manager finishes it, as
    // a reject is refused too.
    if (readLandedApproval(request, state.rows) !== 'NONE') {
      return {
        success: false,
        error:
          'This request was partly carried out. Ask a manager to approve it to finish.',
      };
    }

    const applied = await applyRequestPlan({
      client,
      plan: planSubstituteDecline({
        leave: request,
        shift,
        substituteName: names.get(access.workspaceMemberId) ?? null,
        takeoverMinHours: settings.takeoverMinHours,
      }),
      existingRows: [],
      action: 'REQUEST_DECLINE_SUBSTITUTE',
      actorMemberId: access.workspaceMemberId,
    });

    return {
      success: true,
      request: await fetchShiftRequest(client, request.id),
      notificationFailureCount: applied.notificationFailureCount,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REQUEST_DECLINE_SUBSTITUTE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-request-decline-substitute',
  description:
    'Route: the substitute named on a leave declines it; the leave opens to the whole team.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REQUEST_DECLINE_SUBSTITUTE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
