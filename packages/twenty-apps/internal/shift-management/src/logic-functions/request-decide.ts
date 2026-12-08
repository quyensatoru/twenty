import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_REQUEST_DECIDE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REQUEST_DECIDE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type RequestPlan } from '../types/request-plan';
import { planRequestApproval } from '../utils/plan-request-approval.util';
import { planRequestRejection } from '../utils/plan-request-withdrawal.util';
import { readAttendancePunch } from '../utils/read-attendance-punch.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readLandedApproval } from '../utils/read-landed-approval.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { applyRequestPlan } from './utils/apply-request-plan.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchShiftRequest } from './utils/fetch-shift-request.util';
import { fetchShift } from './utils/fetch-shift.util';
import { findLockedMonth } from './utils/find-locked-month.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listShiftRequests } from './utils/list-shift-requests.util';
import { loadSegmentState } from './utils/load-segment-state.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';

type DecideBody = {
  requestId?: unknown;
  decision?: unknown;
  note?: unknown;
  checkInAt?: unknown;
  checkOutAt?: unknown;
};

const UNDECIDED_STATUSES = ['PENDING', 'OPEN_FOR_COVER'];

// A manager approves or rejects a request. The approval is planned against
// the rows as they are now (a window someone else took meanwhile refuses),
// and nothing is written into a locked month (edge 21). On an attendance fix
// the manager may set other punches ("Sửa giờ").
const handler = async (
  event: RoutePayload<DecideBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const requestId = readRequestText(body.requestId);

    if (requestId === null) {
      return { success: false, error: 'requestId is required.' };
    }

    if (body.decision !== 'APPROVE' && body.decision !== 'REJECT') {
      return { success: false, error: 'decision must be APPROVE or REJECT.' };
    }

    const checkIn = readAttendancePunch(body.checkInAt, 'checkInAt');

    if (!checkIn.ok) {
      return { success: false, error: checkIn.error, values: checkIn.values };
    }

    const checkOut = readAttendancePunch(body.checkOutAt, 'checkOutAt');

    if (!checkOut.ok) {
      return { success: false, error: checkOut.error, values: checkOut.values };
    }

    const client = createAppClient();
    const request = await fetchShiftRequest(client, requestId);

    if (request === null) {
      return { success: false, error: 'Request not found.' };
    }

    if (!UNDECIDED_STATUSES.includes(request.status)) {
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

    const now = new Date();
    const note = readRequestText(body.note);
    const actorMemberId = access.workspaceMemberId;
    const [state, swapShift, parentLeave, childClaims, settings] =
      await Promise.all([
        loadSegmentState({ client, fromDate: shift.date, toDate: shift.date }),
        request.swapShiftId === null
          ? Promise.resolve(null)
          : fetchShift(client, request.swapShiftId),
        request.parentRequestId === null
          ? Promise.resolve(null)
          : fetchShiftRequest(client, request.parentRequestId),
        request.requestType === 'LEAVE'
          ? listShiftRequests(client, [{ parentRequestId: { eq: request.id } }])
          : Promise.resolve([]),
        readShiftSettings(client),
      ]);
    const rows = [
      ...state.rows,
      ...(swapShift === null ||
      state.rows.some((row) => row.id === swapShift.id)
        ? []
        : [swapShift]),
    ];
    let plan: RequestPlan;

    if (body.decision === 'APPROVE') {
      const decision = planRequestApproval({
        request,
        parentLeave,
        rows,
        attendance: { checkInAt: checkIn.punch, checkOutAt: checkOut.punch },
        memberNames: await fetchMemberNames(client, [
          request.requesterId,
          request.substituteMemberId,
        ]),
        settings,
        actorMemberId,
        reviewNote: note,
        now,
      });

      if (!decision.ok) {
        return {
          success: false,
          error: decision.error.message,
          values: decision.error.values,
        };
      }

      plan = decision;
    } else {
      if (readLandedApproval(request, rows) !== 'NONE') {
        return {
          success: false,
          error: 'This request was already carried out. Approve it to finish.',
        };
      }

      // Rejecting a leave rejects its pending claims too.
      if (
        childClaims.some(
          (claim) =>
            claim.status === 'PENDING' &&
            readLandedApproval(claim, rows) !== 'NONE',
        )
      ) {
        return {
          success: false,
          error:
            'A claim on this leave was already carried out. Approve that claim to finish.',
        };
      }

      plan = planRequestRejection({
        request,
        shift,
        rows,
        childClaims,
        actorMemberId,
        reviewNote: note,
        now,
      });
    }

    if ((await findLockedMonth(client, plan.touchedDates)) !== null) {
      return {
        success: false,
        error: 'This month is locked. Unlock it before changing its shifts.',
      };
    }

    const applied = await applyRequestPlan({
      client,
      plan,
      existingRows: rows,
      action:
        body.decision === 'APPROVE' ? 'REQUEST_APPROVE' : 'REQUEST_REJECT',
      actorMemberId,
    });

    return {
      success: true,
      request: await fetchShiftRequest(client, request.id),
      createdShifts: applied.createdRows,
      notificationFailureCount: applied.notificationFailureCount,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REQUEST_DECIDE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-request-decide',
  description:
    'Route: a manager approves or rejects a shift request; approvals split, swap or fix the shifts.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REQUEST_DECIDE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
