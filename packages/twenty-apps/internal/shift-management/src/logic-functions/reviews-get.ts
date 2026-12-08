import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { APP_REVIEW_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_REVIEWS_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REVIEWS_GET_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type AppReviewRow } from '../types/app-review-row';
import { buildReviewsOverview } from '../utils/build-reviews-overview.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readReviewsQuery } from '../utils/read-reviews-query.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShiftSettingRow } from './utils/fetch-shift-setting-row.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllPages } from './utils/list-all-pages.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type QueryParameters = Record<string, string | undefined>;

const ALL_APPS = 'ALL';

// The Review screen (spec 8) for the whole team: the month's cards and star
// distribution for `app`, and the review list narrowed by `rating` and
// `search`. Reviews belong to no CS, so there is nothing to scope by member.
const handler = async (
  event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const query: QueryParameters = event.queryStringParameters ?? {};
    const request = readReviewsQuery(query, new Date());

    if (!request.ok) {
      return { success: false, error: request.error };
    }

    const { month, startsAt, endsAt, appName, rating, search } = request.value;
    const client = createAppClient();
    const [reviews, settingRow] = await Promise.all([
      listAllPages<AppReviewRow>({
        client,
        queryName: 'appReviews',
        filter: {
          and: [
            { publishedAt: { gte: startsAt } },
            { publishedAt: { lt: endsAt } },
            ...(appName === null ? [] : [{ appName: { eq: appName } }]),
          ],
        },
        orderBy: [{ publishedAt: 'DescNullsLast' }, { id: 'DescNullsLast' }],
        selection: APP_REVIEW_SELECTION,
      }),
      fetchShiftSettingRow(client),
    ]);

    return {
      success: true,
      month,
      app: appName ?? ALL_APPS,
      canSync: roleMeetsAccessLevel(access.role, 'MANAGE'),
      syncedAt: settingRow?.crispSyncedAt ?? null,
      ...buildReviewsOverview({ reviews, rating, search }),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REVIEWS_GET_LOGIC_FUNCTION_UID,
  name: 'cs-shift-reviews-get',
  description:
    'Route: the App Store reviews of one month, with the month cards and star distribution.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REVIEWS_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
