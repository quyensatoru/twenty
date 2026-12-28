import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { APP_REVIEW_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_BONUS_REVIEW_SAVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_BONUS_REVIEW_SAVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type AppReviewRow } from '../types/app-review-row';
import { getReviewBonusDate } from '../utils/compute-bonus-month.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { getTodayIct } from '../utils/shift-time.util';
import {
  type BonusReviewBody,
  readBonusReviewPatch,
  readManualReview,
} from '../utils/validate-bonus-review-input.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchRecordById } from './utils/fetch-record-by-id.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllPages } from './utils/list-all-pages.util';
import { findClosedMonth } from './utils/list-bonus-months.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

const CLOSED_ERROR = 'This month is closed. Reopen it to change it.';

// With a review id: who the review counts for, its app, and whether its
// deduction is waived. Without one: adds a review by hand.
const handler = async (
  event: RoutePayload<BonusReviewBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const client = createAppClient();

    if (body.reviewId === undefined || body.reviewId === null) {
      const request = readManualReview(body, getTodayIct());

      if (!request.ok) {
        return { success: false, error: request.error };
      }

      const { data } = request;
      const month = getTodayIct(new Date(data.publishedAt ?? '')).slice(0, 7);

      if ((await findClosedMonth(client, [month])) !== null) {
        return { success: false, error: CLOSED_ERROR };
      }

      if (typeof data.externalId === 'string') {
        const existing = await listAllPages<{ id: string }>({
          client,
          queryName: 'appReviews',
          filter: { externalId: { eq: data.externalId } },
          orderBy: [{ id: 'AscNullsLast' }],
          selection: { id: true },
        });

        if (existing.length > 0) {
          return {
            success: false,
            error: 'This review is already in the CRM.',
          };
        }
      }

      const { createAppReview } = (await client.mutation({
        createAppReview: { __args: { data }, id: true },
      })) as { createAppReview: { id: string } };

      await writeActivityLog(client, {
        actorMemberId: access.workspaceMemberId,
        action: 'BONUS_REVIEW_ADD',
        entity: 'appReview',
        entityId: createAppReview.id,
        summary: `Added a ${data.rating}★ review from ${data.storeName} by hand`,
        newValue: data,
      });

      return { success: true, reviewId: createAppReview.id };
    }

    if (typeof body.reviewId !== 'string' || body.reviewId.trim() === '') {
      return { success: false, error: 'reviewId is not valid.' };
    }

    const request = readBonusReviewPatch(body);

    if (!request.ok) {
      return { success: false, error: request.error };
    }

    const review = await fetchRecordById<AppReviewRow>({
      client,
      queryName: 'appReviews',
      id: body.reviewId,
      selection: APP_REVIEW_SELECTION,
    });

    if (review === null) {
      return { success: false, error: 'This review no longer exists.' };
    }

    const month = getReviewBonusDate(review)?.slice(0, 7) ?? null;

    if ((await findClosedMonth(client, [month])) !== null) {
      return { success: false, error: CLOSED_ERROR };
    }

    await client.mutation({
      updateAppReview: {
        __args: { id: review.id, data: request.data },
        id: true,
      },
    });
    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'BONUS_REVIEW_SAVE',
      entity: 'appReview',
      entityId: review.id,
      summary: `Changed how the ${review.storeName ?? ''} review counts for the bonus`,
      oldValue: Object.fromEntries(
        Object.keys(request.data).map((key) => [
          key,
          review[key as keyof AppReviewRow],
        ]),
      ),
      newValue: request.data,
    });

    return { success: true, reviewId: review.id };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_BONUS_REVIEW_SAVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-bonus-review-save',
  description:
    'Route: a manager gives a review to one CS, waives its deduction, or adds a review by hand.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_BONUS_REVIEW_SAVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
