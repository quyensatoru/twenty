import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CRISP_RESPONSE_WAIT_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_CRISP_WAIT_IGNORE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_CRISP_WAIT_IGNORE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type Connection } from '../types/connection';
import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import { readErrorMessage } from '../utils/read-error-message.util';
import { getTodayIct } from '../utils/shift-time.util';
import { getMonthOfIctDate } from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type IgnoreBody = { waitId?: unknown; reason?: unknown };

// "Bỏ qua lần này" (AC-23): the wait stays stored but no longer counts as a
// slow reply anywhere. The month's timesheet keeps its figures once locked.
const handler = async (
  event: RoutePayload<IgnoreBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};

    if (typeof body.waitId !== 'string' || body.waitId.trim() === '') {
      return { success: false, error: 'waitId is required.' };
    }

    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

    if (reason === '') {
      return { success: false, error: 'Write why this wait is excluded.' };
    }

    const client = createAppClient();
    const { crispResponseWaits } = (await client.query({
      crispResponseWaits: {
        __args: { filter: { id: { eq: body.waitId } }, first: 1 },
        edges: { node: CRISP_RESPONSE_WAIT_SELECTION },
      },
    })) as { crispResponseWaits: Connection<CrispResponseWaitRow> };
    const wait = crispResponseWaits?.edges?.[0]?.node;

    if (wait === undefined) {
      return { success: false, error: 'This wait no longer exists.' };
    }

    if (wait.ignoredAt !== null) {
      return { success: false, error: 'This wait is already excluded.' };
    }

    if (
      wait.customerMessageAt !== null &&
      (await isMonthLocked(
        client,
        getMonthOfIctDate(getTodayIct(new Date(wait.customerMessageAt))),
      ))
    ) {
      return {
        success: false,
        error: 'Unlock the month before changing its figures.',
      };
    }

    const ignoredAt = new Date().toISOString();
    const patch = {
      ignoredAt,
      ignoredById: access.workspaceMemberId,
      ignoreReason: reason,
    };
    const { updateCrispResponseWait } = (await client.mutation({
      updateCrispResponseWait: {
        __args: { id: wait.id, data: patch },
        ...CRISP_RESPONSE_WAIT_SELECTION,
      },
    })) as { updateCrispResponseWait: CrispResponseWaitRow };

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'CRISP_WAIT_IGNORE',
      entity: 'crispResponseWait',
      entityId: wait.id,
      summary: `Excluded a ${wait.waitMinutes ?? '?'}-minute ${wait.level} Chatwoot wait: ${reason}`,
      oldValue: { ignoredAt: null, ignoreReason: null, level: wait.level },
      newValue: patch,
    });

    return { success: true, wait: updateCrispResponseWait };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_CRISP_WAIT_IGNORE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-crisp-wait-ignore',
  description:
    'Route: a manager excludes one Crisp wait from the slow-reply counts, with a reason.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_CRISP_WAIT_IGNORE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
