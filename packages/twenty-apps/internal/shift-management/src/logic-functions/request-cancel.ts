import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_REQUEST_CANCEL_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REQUEST_CANCEL_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ApiClient } from '../types/api-client';
import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import { planRequestCancel } from '../utils/plan-request-withdrawal.util';
import { getRootShiftId } from '../utils/plan-takeover-split.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { applyRequestPlan } from './utils/apply-request-plan.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchShiftRequest } from './utils/fetch-shift-request.util';
import { fetchShift } from './utils/fetch-shift.util';
import { findLockedMonth } from './utils/find-locked-month.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { listShiftRequests } from './utils/list-shift-requests.util';
import { loadSegmentState } from './utils/load-segment-state.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type CancelBody = { requestId?: unknown };

// The requests about the pieces of one root that the leave itself did not
// make (a substitute's own leave and the claims on it).
const listPieceRequests = async ({
  client,
  rows,
  rootShiftId,
  knownIds,
}: {
  client: ApiClient;
  rows: ShiftRow[];
  rootShiftId: string;
  knownIds: string[];
}): Promise<ShiftRequestRow[]> => {
  const ids = [
    ...new Set(
      rows.flatMap((row) =>
        getRootShiftId(row) === rootShiftId &&
        row.requestId !== null &&
        !knownIds.includes(row.requestId)
          ? [row.requestId]
          : [],
      ),
    ),
  ];

  if (ids.length === 0) {
    return [];
  }

  const [ownRequests, childRequests] = await Promise.all([
    listShiftRequests(client, [{ id: { in: ids } }]),
    listShiftRequests(client, [{ parentRequestId: { in: ids } }]),
  ]);

  return [...ownRequests, ...childRequests];
};

// The requester takes their own request back. A leave may be taken back after
// it was covered, until the shift starts (edge 14); the hours return to the
// requester and the substitutes are told through the leave.
const handler = async (
  event: RoutePayload<CancelBody>,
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

    if (request.requesterId !== access.workspaceMemberId) {
      return forbidden('You can only cancel your own request.');
    }

    const isLeave = request.requestType === 'LEAVE';
    const shift =
      request.shiftId === null
        ? null
        : await fetchShift(client, request.shiftId);
    const [state, swapShift, childClaims, names] = await Promise.all([
      shift === null
        ? Promise.resolve({ rows: [] })
        : loadSegmentState({
            client,
            fromDate: shift.date,
            toDate: shift.date,
          }),
      request.swapShiftId === null
        ? Promise.resolve(null)
        : fetchShift(client, request.swapShiftId),
      isLeave
        ? listShiftRequests(client, [{ parentRequestId: { eq: request.id } }])
        : Promise.resolve([]),
      fetchMemberNames(client, [request.requesterId]),
    ]);
    const rows = [
      ...state.rows,
      ...(swapShift === null ||
      state.rows.some((row) => row.id === swapShift.id)
        ? []
        : [swapShift]),
    ];
    const pieceRequests =
      shift === null || !isLeave
        ? []
        : await listPieceRequests({
            client,
            rows,
            rootShiftId: getRootShiftId(shift),
            knownIds: [request.id, ...childClaims.map(({ id }) => id)],
          });
    const plan = planRequestCancel({
      request,
      rows,
      childClaims,
      pieceRequests,
      requesterName: names.get(access.workspaceMemberId) ?? null,
      now: new Date(),
    });

    if (!plan.ok) {
      return { success: false, error: plan.error.message };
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
      action: 'REQUEST_CANCEL',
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
  universalIdentifier: SHIFT_REQUEST_CANCEL_LOGIC_FUNCTION_UID,
  name: 'cs-shift-request-cancel',
  description:
    'Route: the requester cancels their own request; a cancelled leave gives the shift back.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REQUEST_CANCEL_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
