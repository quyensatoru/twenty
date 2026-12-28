import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { BONUS_DISPUTE_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_BONUS_DISPUTE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_BONUS_DISPUTE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type BonusDisputeRow } from '../types/bonus-rows';
import { formatMonthName } from '../utils/format-bonus-text.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { readTimesheetMonth } from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { listAllPages } from './utils/list-all-pages.util';
import { loadBonusMonth } from './utils/load-bonus-month.util';
import { notifyBonus } from './utils/notify-bonus.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type DisputeBody = {
  month?: unknown;
  lineKey?: unknown;
  reason?: unknown;
  status?: unknown;
  reply?: unknown;
};

const ABSENCE_KEY_PREFIX = 'absence:';

const readText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

// With a reason, a CS disputes one of their deductions. With a status, a
// manager answers it, or drops a deduction nobody disputed yet.
const handler = async (
  event: RoutePayload<DisputeBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const monthRequest = readTimesheetMonth(body.month, null);
    const lineKey = readText(body.lineKey);
    const reason = readText(body.reason);
    const reply = readText(body.reply);
    const { status } = body;
    const isAnswer = status !== undefined;

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    if (isAnswer && !roleMeetsAccessLevel(access.role, 'MANAGE')) {
      return forbidden('You do not have permission to do this.');
    }

    if (isAnswer && status !== 'ACCEPTED' && status !== 'REJECTED') {
      return { success: false, error: 'status must be ACCEPTED or REJECTED.' };
    }

    if (status === 'REJECTED' && reply === null) {
      return { success: false, error: 'Write a reply to the dispute.' };
    }

    if (!isAnswer && reason === null) {
      return { success: false, error: 'Write why this is not right.' };
    }

    const { month } = monthRequest;
    const client = createAppClient();
    const loaded = await loadBonusMonth(client, month);

    if (loaded.row !== null && loaded.row.closedAt !== null) {
      return {
        success: false,
        error: 'This month is closed. Reopen it to change it.',
      };
    }

    const line = loaded.result.lines.find(
      (entry) => entry.key === lineKey && entry.baseAmount < 0,
    );
    // An absence has no amount, so no line, until a manager enters one.
    const absentShift = loaded.result.todo.absentShifts.find(
      (shift) => `${ABSENCE_KEY_PREFIX}${shift.shiftId}` === lineKey,
    );
    const memberId =
      line?.memberId ?? (isAnswer ? absentShift?.memberId : undefined);

    if (lineKey === null || memberId === undefined) {
      return { success: false, error: 'This deduction no longer exists.' };
    }

    if (!isAnswer && memberId !== access.workspaceMemberId) {
      return forbidden('You do not have permission to do this.');
    }

    const existing =
      (
        await listAllPages<BonusDisputeRow>({
          client,
          queryName: 'bonusDisputes',
          filter: { lineKey: { eq: lineKey } },
          orderBy: [{ id: 'AscNullsLast' }],
          selection: BONUS_DISPUTE_SELECTION,
        })
      )[0] ?? null;

    if (!isAnswer && existing !== null) {
      return { success: false, error: 'This deduction was already disputed.' };
    }

    const now = new Date().toISOString();
    const data = isAnswer
      ? {
          status,
          reply,
          resolvedById: access.workspaceMemberId,
          resolvedAt: now,
        }
      : { status: 'PENDING', reason };
    const mutationName =
      existing === null ? 'createBonusDispute' : 'updateBonusDispute';
    const saved = (await client.mutation({
      [mutationName]: {
        __args:
          existing === null
            ? { data: { lineKey, month, memberId, ...data } }
            : { id: existing.id, data },
        id: true,
      },
    })) as Record<string, { id: string }>;

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: isAnswer ? 'BONUS_DISPUTE_RESOLVE' : 'BONUS_DISPUTE',
      entity: 'bonusDispute',
      entityId: saved[mutationName].id,
      summary: isAnswer
        ? `${status === 'ACCEPTED' ? 'Dropped' : 'Kept'} a deduction of ${month}`
        : `Disputed a deduction of ${month}`,
      oldValue: existing,
      newValue: { lineKey, ...data },
    });
    await notifyBonus(
      client,
      isAnswer
        ? {
            title:
              status === 'ACCEPTED'
                ? 'Một khoản trừ của bạn đã được bỏ'
                : 'Khiếu nại khoản trừ không được chấp nhận',
            body: [`Bảng thưởng ${formatMonthName(month)}`, reply]
              .filter((part) => part !== null)
              .join('\n'),
            recipients: [memberId],
            dedupeKey: `dispute:${lineKey}:${now}`,
            actorMemberId: access.workspaceMemberId,
          }
        : {
            title: `${loaded.memberNameById.get(memberId) ?? 'CS'} khiếu nại một khoản trừ`,
            body: [`Bảng thưởng ${formatMonthName(month)}`, reason].join('\n'),
            recipients: 'MANAGERS',
            dedupeKey: `dispute:${lineKey}:${now}`,
            actorMemberId: access.workspaceMemberId,
          },
    );

    return { success: true };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_BONUS_DISPUTE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-bonus-dispute',
  description:
    'Route: a CS disputes one of their deductions; a manager answers it or drops a deduction.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_BONUS_DISPUTE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
