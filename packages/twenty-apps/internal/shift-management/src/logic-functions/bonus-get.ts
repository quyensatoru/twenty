import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { APP_REVIEW_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_BONUS_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_BONUS_GET_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ApiClient } from '../types/api-client';
import { type AppReviewRow } from '../types/app-review-row';
import {
  type BonusReviewView,
  type BonusScreenOverview,
} from '../types/bonus-screen-overview';
import { getBonusItemMonth } from '../utils/bonus-item-rules.util';
import { getReviewBonusDate } from '../utils/compute-bonus-month.util';
import { readFormerMemberName } from '../utils/former-member.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { getIctMonthValue } from '../utils/shift-calendar.util';
import { MILLISECONDS_PER_DAY } from '../utils/shift-time.util';
import { suggestReviewMember } from '../utils/suggest-review-member.util';
import {
  getMonthInstantRange,
  hasMonthEnded,
  readTimesheetMonth,
} from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllPages } from './utils/list-all-pages.util';
import { loadBonusMonth } from './utils/load-bonus-month.util';
import { readShiftAccess } from './utils/read-shift-access.util';

// A merchant can fix or delete a bad review months after writing it.
const BAD_REVIEW_LOOKBACK_DAYS = 365;
const BAD_REVIEW_MAX_RATING = 4;

const listBadReviews = (
  client: ApiClient,
  month: string,
): Promise<AppReviewRow[]> => {
  const { startsAt, endsAt } = getMonthInstantRange(month);

  return listAllPages<AppReviewRow>({
    client,
    queryName: 'appReviews',
    filter: {
      and: [
        {
          publishedAt: {
            gte: new Date(
              Date.parse(startsAt) -
                BAD_REVIEW_LOOKBACK_DAYS * MILLISECONDS_PER_DAY,
            ).toISOString(),
          },
        },
        { publishedAt: { lt: endsAt } },
        {
          or: [
            { rating: { lte: BAD_REVIEW_MAX_RATING } },
            { originalRating: { lte: BAD_REVIEW_MAX_RATING } },
          ],
        },
      ],
    },
    orderBy: [{ publishedAt: 'DescNullsLast' }, { id: 'DescNullsLast' }],
    selection: APP_REVIEW_SELECTION,
  });
};

// One month of the bonus sheet: the whole team for a manager, the caller's own
// lines for a CS. A closed month answers from the figures frozen at closing.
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
    const monthRequest = readTimesheetMonth(
      event.queryStringParameters?.month,
      getIctMonthValue(now),
    );

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    const { month } = monthRequest;
    const canManage = roleMeetsAccessLevel(access.role, 'MANAGE');
    const client = createAppClient();
    const [loaded, badReviews] = await Promise.all([
      loadBonusMonth(client, month),
      listBadReviews(client, month),
    ]);
    const closedAt = loaded.row?.closedAt ?? null;
    const snapshot = closedAt === null ? null : (loaded.row?.snapshot ?? null);
    const sheet = snapshot ?? {
      config: loaded.config,
      members: loaded.result.members,
      lines: loaded.result.lines,
    };
    const isVisible = ({ memberId }: { memberId: string | null }): boolean =>
      canManage || memberId === access.workspaceMemberId;

    const overview: BonusScreenOverview = {
      month,
      currentMemberId: access.workspaceMemberId,
      canManage,
      hasMonthEnded: hasMonthEnded(month, now),
      closedAt,
      isImported: snapshot?.isImported === true,
      config: canManage
        ? sheet.config
        : {
            ...sheet.config,
            bcMemberIds: sheet.config.bcMemberIds.filter(
              (memberId) => memberId === access.workspaceMemberId,
            ),
          },
      members: sheet.members.filter(isVisible),
      lines: sheet.lines.filter(isVisible),
      items: loaded.items.filter(
        (item) => isVisible(item) && getBonusItemMonth(item) === month,
      ),
      todo: canManage ? loaded.result.todo : null,
      reviews: canManage
        ? loaded.reviews.map(
            ({
              crispMessageId: _crispMessageId,
              lastEmailAt: _lastEmailAt,
              externalId: _externalId,
              ...review
            }): BonusReviewView => ({
              ...review,
              bonusDate: getReviewBonusDate(review) ?? '',
              suggestedMemberId: suggestReviewMember(
                review.body,
                loaded.shiftMembers,
              ),
            }),
          )
        : [],
      people: canManage
        ? [...loaded.memberNameById]
            .filter(
              ([memberId]) =>
                readFormerMemberName(memberId) === null ||
                loaded.reviews.some((review) => review.csMemberId === memberId),
            )
            .map(([memberId, memberName]) => ({ memberId, memberName }))
        : [],
      badReviewOptions: badReviews.map((review) => ({
        id: review.id,
        appName: review.appName,
        storeName: review.storeName,
        shopDomain: review.shopDomain,
        rating: review.rating,
        originalRating: review.originalRating,
        publishedAt: review.publishedAt,
      })),
    };

    return { success: true, ...overview };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_BONUS_GET_LOGIC_FUNCTION_UID,
  name: 'cs-shift-bonus-get',
  description:
    'Route: one month of CS bonuses and deductions, the whole team for a manager and the own lines for a CS.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_BONUS_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
