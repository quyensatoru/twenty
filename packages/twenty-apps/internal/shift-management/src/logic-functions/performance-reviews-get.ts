import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { APP_REVIEW_SELECTION } from '../constants/record-selections';
import { PERFORMANCE_REVIEWS_ROUTE_PATH } from '../constants/route-paths';
import { PERFORMANCE_REVIEWS_GET_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type AppReviewRow } from '../types/app-review-row';
import { type PerformanceReviewStats } from '../types/performance';
import { buildReviewStats } from '../utils/build-review-stats.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { getIctMonthValue } from '../utils/shift-calendar.util';
import { getMonthInstantRange } from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllPages } from './utils/list-all-pages.util';
import { readShiftAccess } from './utils/read-shift-access.util';

const ALL_APPS = 'ALL';
const YEAR_PATTERN = /^20\d{2}$/;

// Counts only, no money: a CS sees the whole team, like the sheet did.
const handler = async (
  event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const query = event.queryStringParameters ?? {};
    const yearText = query.year ?? getIctMonthValue(new Date()).slice(0, 4);
    const app = query.app ?? ALL_APPS;

    if (!YEAR_PATTERN.test(yearText)) {
      return { success: false, error: 'year must be in the form YYYY.' };
    }

    const { startsAt } = getMonthInstantRange(`${yearText}-01`);
    const { endsAt } = getMonthInstantRange(`${yearText}-12`);
    const inYear = (field: string) => ({
      and: [{ [field]: { gte: startsAt } }, { [field]: { lt: endsAt } }],
    });
    const isInYear = { or: [inYear('publishedAt'), inYear('ratingCountedAt')] };
    const client = createAppClient();
    const reviews = await listAllPages<AppReviewRow>({
      client,
      queryName: 'appReviews',
      filter:
        app === ALL_APPS
          ? isInYear
          : { and: [isInYear, { appName: { eq: app } }] },
      orderBy: [{ publishedAt: 'DescNullsLast' }, { id: 'DescNullsLast' }],
      selection: APP_REVIEW_SELECTION,
    });
    const year = Number(yearText);
    const stats: PerformanceReviewStats = {
      year,
      app,
      ...buildReviewStats({
        reviews,
        year,
        memberNameById: await fetchMemberNames(
          client,
          reviews.map((review) => review.csMemberId),
        ),
      }),
    };

    return { success: true, ...stats };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: PERFORMANCE_REVIEWS_GET_LOGIC_FUNCTION_UID,
  name: 'cs-performance-reviews-get',
  description:
    'Route: one year of App Store reviews counted per month, by CS, stars and length.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: PERFORMANCE_REVIEWS_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
