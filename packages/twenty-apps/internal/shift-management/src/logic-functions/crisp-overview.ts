import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import {
  CRISP_RESPONSE_WAIT_SELECTION,
  CRISP_SHIFT_SELECTION,
} from '../constants/record-selections';
import { CS_SHIFT_CRISP_OVERVIEW_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_CRISP_OVERVIEW_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ApiClient } from '../types/api-client';
import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import { type CrispShiftRow } from '../types/crisp-shift-row';
import { buildCrispOverview } from '../utils/build-crisp-overview.util';
import { readWaitLevelByNow } from '../utils/compute-response-waits.util';
import { mergeShiftSettings } from '../utils/merge-shift-settings.util';
import { readCrispOverviewPeriod } from '../utils/read-crisp-overview-period.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchShiftSettingRow } from './utils/fetch-shift-setting-row.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllPages } from './utils/list-all-pages.util';
import { listShiftsByIds } from './utils/list-shifts-by-ids.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type QueryParameters = Record<string, string | undefined>;

const ALL_APPS = 'ALL';

const listPeriodWaits = ({
  client,
  startsAt,
  endsAt,
  appName,
}: {
  client: ApiClient;
  startsAt: string;
  endsAt: string;
  appName: string | null;
}): Promise<CrispResponseWaitRow[]> =>
  listAllPages<CrispResponseWaitRow>({
    client,
    queryName: 'crispResponseWaits',
    filter: {
      and: [
        { customerMessageAt: { gte: startsAt } },
        { customerMessageAt: { lt: endsAt } },
        ...(appName === null ? [] : [{ appName: { eq: appName } }]),
      ],
    },
    orderBy: [{ customerMessageAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: CRISP_RESPONSE_WAIT_SELECTION,
  });

const listWaitingNow = (
  client: ApiClient,
  appName: string | null,
): Promise<CrispResponseWaitRow[]> =>
  listAllPages<CrispResponseWaitRow>({
    client,
    queryName: 'crispResponseWaits',
    filter: {
      and: [
        { level: { eq: 'PENDING' } },
        { endedAt: { is: 'NULL' } },
        { ignoredAt: { is: 'NULL' } },
        ...(appName === null ? [] : [{ appName: { eq: appName } }]),
      ],
    },
    orderBy: [{ customerMessageAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: CRISP_RESPONSE_WAIT_SELECTION,
  });

// The Crisp screen (spec 7.2) for the whole team: cards, the per-CS table, the
// slow and outside-shift lists and the customers waiting now, for `weekStart`
// (plus the per-shift grid) or `month` (shiftGrid null). `app` narrows it all.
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
    const periodRequest = readCrispOverviewPeriod(query);

    if (!periodRequest.ok) {
      return { success: false, error: periodRequest.error };
    }

    const { period } = periodRequest;
    const { days, startsAt, endsAt } = period;
    const appName =
      typeof query.app === 'string' &&
      query.app !== '' &&
      query.app !== ALL_APPS
        ? query.app
        : null;
    const client = createAppClient();
    const [settingRow, waits, waitingNow, weekShifts] = await Promise.all([
      fetchShiftSettingRow(client),
      listPeriodWaits({ client, startsAt, endsAt, appName }),
      listWaitingNow(client, appName),
      listAllPages<CrispShiftRow>({
        client,
        queryName: 'shifts',
        filter: {
          and: [
            { date: { gte: days[0] } },
            { date: { lte: days[days.length - 1] } },
          ],
        },
        orderBy: [
          { date: 'AscNullsLast' },
          { startTime: 'AscNullsLast' },
          { id: 'AscNullsLast' },
        ],
        selection: CRISP_SHIFT_SELECTION,
      }),
    ]);
    const knownShiftIds = new Set(weekShifts.map((shift) => shift.id));
    const otherShifts = await listShiftsByIds<CrispShiftRow>({
      client,
      shiftIds: [...waits, ...waitingNow]
        .flatMap((wait) => wait.shiftIds ?? [])
        .filter((shiftId) => !knownShiftIds.has(shiftId)),
      selection: CRISP_SHIFT_SELECTION,
    });
    const shifts = [...weekShifts, ...otherShifts];
    const memberNameById = await fetchMemberNames(client, [
      ...shifts.map((shift) => shift.memberId),
      ...[...waits, ...waitingNow].flatMap((wait) => wait.memberIds ?? []),
    ]);
    const settings = mergeShiftSettings(settingRow);

    return {
      success: true,
      period: period.kind,
      weekStart: period.weekStart,
      weekEnd: period.kind === 'WEEK' ? days[days.length - 1] : null,
      month: period.month,
      app: appName ?? ALL_APPS,
      canIgnore: roleMeetsAccessLevel(access.role, 'MANAGE'),
      thresholds: {
        slowReplyMinutes: settings.slowReplyMinutes,
        verySlowReplyMinutes: settings.verySlowReplyMinutes,
      },
      crispSyncedAt: settingRow?.crispSyncedAt ?? null,
      ...buildCrispOverview({
        days,
        includeShiftGrid: period.kind === 'WEEK',
        waits: waits.map((wait) => readWaitLevelByNow(wait, now, settings)),
        waitingNow,
        shifts,
        memberNameById,
        now,
      }),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_CRISP_OVERVIEW_LOGIC_FUNCTION_UID,
  name: 'cs-shift-crisp-overview',
  description:
    'Route: Crisp reply speed of one week per CS and per shift, the slow and outside-shift waits, and the customers waiting now.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_CRISP_OVERVIEW_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
