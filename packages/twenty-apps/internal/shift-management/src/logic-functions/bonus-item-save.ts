import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import {
  APP_REVIEW_SELECTION,
  BONUS_ITEM_SELECTION,
} from '../constants/record-selections';
import { CS_SHIFT_BONUS_ITEM_SAVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_BONUS_ITEM_SAVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ApiClient } from '../types/api-client';
import { type AppReviewRow } from '../types/app-review-row';
import { type BonusItemRow } from '../types/bonus-rows';
import {
  getBonusItemMonth,
  isViolationKind,
} from '../utils/bonus-item-rules.util';
import { BONUS_ITEM_KIND_NAMES } from '../utils/format-bonus-text.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readOptionalRecordId } from '../utils/read-route-input.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { getTodayIct } from '../utils/shift-time.util';
import {
  type BonusItemBody,
  type BonusItemData,
  validateBonusItemInput,
} from '../utils/validate-bonus-item-input.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchRecordById } from './utils/fetch-record-by-id.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { listAllPages } from './utils/list-all-pages.util';
import { findClosedMonth } from './utils/list-bonus-months.util';
import { notifyBonus } from './utils/notify-bonus.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

// A bad review or an absent shift is settled by one live item.
const findSameSubject = async (
  client: ApiClient,
  { reviewId, shiftId }: BonusItemData,
  ownId: string | null,
): Promise<BonusItemRow | null> => {
  if (reviewId === null && shiftId === null) {
    return null;
  }

  const items = await listAllPages<BonusItemRow>({
    client,
    queryName: 'bonusItems',
    filter:
      reviewId === null
        ? { shiftId: { eq: shiftId } }
        : { reviewId: { eq: reviewId } },
    orderBy: [{ id: 'AscNullsLast' }],
    selection: BONUS_ITEM_SELECTION,
  });

  return (
    items.find(
      (item) =>
        item.id !== ownId &&
        (item.status === 'PENDING' || item.status === 'APPROVED'),
    ) ?? null
  );
};

// A CS submits or corrects their own bonus, which then waits for a manager.
// What a manager enters is approved at once.
const handler = async (
  event: RoutePayload<BonusItemBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const canManage = roleMeetsAccessLevel(access.role, 'MANAGE');
    const recordId = readOptionalRecordId(body.id);

    if (!recordId.ok) {
      return { success: false, error: 'id is not valid.' };
    }

    const request = validateBonusItemInput({
      body,
      canManage,
      actorMemberId: access.workspaceMemberId,
      today: getTodayIct(),
    });

    if (!request.ok) {
      return { success: false, error: request.error };
    }

    const client = createAppClient();
    const existing =
      recordId.id === null
        ? null
        : await fetchRecordById<BonusItemRow>({
            client,
            queryName: 'bonusItems',
            id: recordId.id,
            selection: BONUS_ITEM_SELECTION,
          });

    if (recordId.id !== null && existing === null) {
      return { success: false, error: 'This item no longer exists.' };
    }

    if (existing !== null && !canManage) {
      if (existing.memberId !== access.workspaceMemberId) {
        return forbidden('You do not have permission to do this.');
      }

      if (existing.status !== 'PENDING' && existing.status !== 'REJECTED') {
        return {
          success: false,
          error: 'Only an item still waiting or rejected can be changed.',
        };
      }
    }

    let { data } = request;

    if (data.reviewId !== null) {
      const review = await fetchRecordById<AppReviewRow>({
        client,
        queryName: 'appReviews',
        id: data.reviewId,
        selection: APP_REVIEW_SELECTION,
      });

      if (review === null) {
        return { success: false, error: 'This review no longer exists.' };
      }

      data = {
        ...data,
        appName: review.appName,
        shopDomain: review.shopDomain,
      };
    }

    const closedMonth = await findClosedMonth(client, [
      getBonusItemMonth(data),
      existing === null ? null : getBonusItemMonth(existing),
    ]);

    if (closedMonth !== null) {
      return {
        success: false,
        error: 'This month is closed. Reopen it to change it.',
      };
    }

    const sameSubject = await findSameSubject(
      client,
      data,
      existing?.id ?? null,
    );

    if (sameSubject !== null && data.reviewId === null) {
      return { success: false, error: 'This absence is already logged.' };
    }

    if (sameSubject !== null) {
      return { success: false, error: 'This review already has a request.' };
    }

    const now = new Date().toISOString();
    const status = canManage ? (existing?.status ?? 'APPROVED') : 'PENDING';
    const kindName = BONUS_ITEM_KIND_NAMES[data.kind];
    const values = {
      ...data,
      name: [kindName, data.shopDomain ?? data.occurredOn].join(' · '),
      status,
      ...(existing === null ? { submittedById: access.workspaceMemberId } : {}),
      ...(existing === null && canManage
        ? { decidedById: access.workspaceMemberId, decidedAt: now }
        : {}),
      ...(canManage
        ? {}
        : { decidedById: null, decidedAt: null, decisionNote: null }),
    };
    const mutationName =
      existing === null ? 'createBonusItem' : 'updateBonusItem';
    const saved = (await client.mutation({
      [mutationName]: {
        __args: {
          ...(existing === null ? {} : { id: existing.id }),
          data: values,
        },
        id: true,
      },
    })) as Record<string, { id: string }>;
    const itemId = saved[mutationName].id;

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: existing === null ? 'BONUS_ITEM_ADD' : 'BONUS_ITEM_EDIT',
      entity: 'bonusItem',
      entityId: itemId,
      summary: `${existing === null ? 'Added' : 'Changed'} a bonus sheet item: ${data.kind}`,
      oldValue: existing,
      newValue: values,
    });

    if (!canManage) {
      const names = await fetchMemberNames(client, [access.workspaceMemberId]);

      await notifyBonus(client, {
        title: `${names.get(access.workspaceMemberId) ?? 'CS'} gửi khoản thưởng chờ duyệt`,
        body: [kindName, data.shopDomain, data.chatUrl]
          .filter((part) => part !== null)
          .join('\n'),
        recipients: 'MANAGERS',
        dedupeKey: `item:${itemId}:${now}`,
        actorMemberId: access.workspaceMemberId,
      });
    } else if (existing === null && isViolationKind(data.kind)) {
      await notifyBonus(client, {
        title: 'Bạn có một khoản trừ mới',
        body: [
          kindName,
          data.note,
          'Nếu thấy chưa đúng, mở Performance để khiếu nại.',
        ]
          .filter((part) => part !== null)
          .join('\n'),
        recipients: data.memberId === null ? [] : [data.memberId],
        dedupeKey: `item:${itemId}:${now}`,
        actorMemberId: access.workspaceMemberId,
      });
    }

    return { success: true, itemId };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_BONUS_ITEM_SAVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-bonus-item-save',
  description:
    'Route: a CS submits an upsell, testimonial or handled bad review; a manager also logs violations.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_BONUS_ITEM_SAVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
