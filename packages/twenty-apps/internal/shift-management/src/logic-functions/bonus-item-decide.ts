import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { BONUS_ITEM_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_BONUS_ITEM_DECIDE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_BONUS_ITEM_DECIDE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type BonusItemRow } from '../types/bonus-rows';
import {
  getBonusItemMonth,
  isViolationKind,
} from '../utils/bonus-item-rules.util';
import { BONUS_ITEM_KIND_NAMES } from '../utils/format-bonus-text.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchRecordById } from './utils/fetch-record-by-id.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { findClosedMonth } from './utils/list-bonus-months.util';
import { notifyBonus } from './utils/notify-bonus.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type DecideBody = { id?: unknown; decision?: unknown; decisionNote?: unknown };

const DECISION_NAMES = {
  APPROVED: 'đã được duyệt',
  REJECTED: 'bị từ chối',
  CANCELLED: 'đã được huỷ',
} as const;

type Decision = keyof typeof DECISION_NAMES;

const isDecision = (value: unknown): value is Decision =>
  typeof value === 'string' && value in DECISION_NAMES;

// A manager approves, rejects or cancels an item; a CS can only withdraw their
// own while it waits.
const handler = async (
  event: RoutePayload<DecideBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const { id, decision, decisionNote: note } = event.body ?? {};

    if (typeof id !== 'string' || id.trim() === '' || !isDecision(decision)) {
      return { success: false, error: 'Choose an item and a decision.' };
    }

    const decisionNote =
      typeof note === 'string' && note.trim() !== '' ? note.trim() : null;

    if (decision === 'REJECTED' && decisionNote === null) {
      return { success: false, error: 'Write why it is rejected.' };
    }

    const client = createAppClient();
    const item = await fetchRecordById<BonusItemRow>({
      client,
      queryName: 'bonusItems',
      id,
      selection: BONUS_ITEM_SELECTION,
    });

    if (item === null) {
      return { success: false, error: 'This item no longer exists.' };
    }

    if (!roleMeetsAccessLevel(access.role, 'MANAGE')) {
      if (
        item.memberId !== access.workspaceMemberId ||
        decision !== 'CANCELLED'
      ) {
        return forbidden('You do not have permission to do this.');
      }

      if (item.status !== 'PENDING') {
        return {
          success: false,
          error: 'Only an item still waiting can be withdrawn.',
        };
      }
    }

    if (item.status === 'CANCELLED') {
      return { success: false, error: 'This item was cancelled.' };
    }

    if ((await findClosedMonth(client, [getBonusItemMonth(item)])) !== null) {
      return {
        success: false,
        error: 'This month is closed. Reopen it to change it.',
      };
    }

    const now = new Date().toISOString();
    const data = {
      status: decision,
      decisionNote,
      decidedById: access.workspaceMemberId,
      decidedAt: now,
    };

    await client.mutation({
      updateBonusItem: { __args: { id, data }, id: true },
    });
    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'BONUS_ITEM_DECIDE',
      entity: 'bonusItem',
      entityId: id,
      summary: `Set a ${item.kind} item to ${decision}`,
      oldValue: { status: item.status, decisionNote: item.decisionNote },
      newValue: data,
    });
    await notifyBonus(client, {
      title: `${isViolationKind(item.kind) ? 'Khoản trừ' : 'Khoản thưởng'} ${DECISION_NAMES[decision]}`,
      body: [BONUS_ITEM_KIND_NAMES[item.kind], item.shopDomain, decisionNote]
        .filter((part) => part !== null)
        .join('\n'),
      recipients: item.memberId === null ? [] : [item.memberId],
      dedupeKey: `decide:${id}:${now}`,
      actorMemberId: access.workspaceMemberId,
    });

    return { success: true };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_BONUS_ITEM_DECIDE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-bonus-item-decide',
  description:
    'Route: a manager approves, rejects or cancels a bonus sheet item; a CS withdraws their own waiting one.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_BONUS_ITEM_DECIDE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
