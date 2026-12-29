import { defineLogicFunction } from 'twenty-sdk/define';

import { PERFORMANCE_FHRT_ROUTE_PATH } from '../constants/route-paths';
import { PERFORMANCE_FHRT_GET_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type PerformanceFhrt } from '../types/performance';
import { buildFhrtMonths } from '../utils/build-fhrt-months.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listBonusMonths } from './utils/list-bonus-months.util';
import { readShiftAccess } from './utils/read-shift-access.util';

// The ranking is open to the team; the money behind it is only the caller's.
const handler = async (
  _event: unknown,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const canManage = roleMeetsAccessLevel(access.role, 'MANAGE');
    const client = createAppClient();
    const rows = await listBonusMonths(client);
    const memberNameById = await fetchMemberNames(
      client,
      rows.flatMap((row) => [
        ...Object.keys(row.memberInputs ?? {}),
        ...(row.snapshot?.members ?? []).map((member) => member.memberId),
      ]),
    );
    const fhrt: PerformanceFhrt = {
      canManage,
      months: buildFhrtMonths(rows, memberNameById).map((month) => ({
        ...month,
        entries: month.entries.map((entry) => ({
          ...entry,
          amount:
            canManage || entry.memberId === access.workspaceMemberId
              ? entry.amount
              : null,
        })),
      })),
    };

    return { success: true, ...fhrt };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: PERFORMANCE_FHRT_GET_LOGIC_FUNCTION_UID,
  name: 'cs-performance-fhrt-get',
  description:
    'Route: the first human response time of every CS, ranked month by month.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: PERFORMANCE_FHRT_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
