import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_BONUS_CLOSE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_BONUS_CLOSE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { isBonusMonthReady } from '../utils/compute-bonus-month.util';
import { formatMonthName } from '../utils/format-bonus-text.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import {
  hasMonthEnded,
  readTimesheetMonth,
} from '../utils/timesheet-month.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { loadBonusMonth } from './utils/load-bonus-month.util';
import { notifyBonus } from './utils/notify-bonus.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { saveBonusMonthRow } from './utils/save-bonus-month-row.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type CloseBody = { month?: unknown; action?: unknown };

// Closing freezes the figures a payout is made from. Reopening drops them, and
// is refused once a later month was closed: its refunds were read from them.
const handler = async (
  event: RoutePayload<CloseBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const { month: requestedMonth, action } = event.body ?? {};
    const monthRequest = readTimesheetMonth(requestedMonth, null);

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    if (action !== 'CLOSE' && action !== 'REOPEN') {
      return { success: false, error: 'action must be CLOSE or REOPEN.' };
    }

    const { month } = monthRequest;
    const isClosing = action === 'CLOSE';
    const now = new Date();
    const client = createAppClient();
    const { row, months, config, result } = await loadBonusMonth(client, month);
    const isClosed = row !== null && row.closedAt !== null;

    if (isClosing && isClosed) {
      return { success: false, error: 'This month is already closed.' };
    }

    if (!isClosing && !isClosed) {
      return { success: false, error: 'This month is not closed.' };
    }

    if (!isClosing && row?.snapshot?.isImported === true) {
      return {
        success: false,
        error: 'This month was copied from the old sheet and stays closed.',
      };
    }

    if (isClosing && !hasMonthEnded(month, now)) {
      return { success: false, error: 'This month has not ended yet.' };
    }

    if (isClosing && !isBonusMonthReady(result.todo)) {
      return {
        success: false,
        error: 'Finish the remaining steps before closing the month.',
      };
    }

    if (
      months.some((entry) => entry.closedAt !== null && entry.month > month)
    ) {
      return {
        success: false,
        error: 'A later month is already closed. Reopen that one first.',
      };
    }

    const entityId = await saveBonusMonthRow(client, {
      month,
      row,
      data: isClosing
        ? {
            snapshot: { config, members: result.members, lines: result.lines },
            closedAt: now.toISOString(),
            closedById: access.workspaceMemberId,
          }
        : { snapshot: null, closedAt: null, closedById: null },
    });

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: isClosing ? 'BONUS_MONTH_CLOSE' : 'BONUS_MONTH_REOPEN',
      entity: 'bonusMonth',
      entityId,
      summary: `${isClosing ? 'Closed' : 'Reopened'} the bonus month ${month}`,
      oldValue: isClosing
        ? null
        : { closedAt: row?.closedAt, members: row?.snapshot?.members },
      newValue: isClosing ? { members: result.members } : null,
    });

    if (isClosing) {
      await notifyBonus(client, {
        title: `Đã chốt bảng thưởng ${formatMonthName(month)}`,
        body: 'Mở Performance để xem chi tiết các khoản của bạn.',
        recipients: result.members.map((member) => member.memberId),
        dedupeKey: `close:${month}:${now.toISOString()}`,
        actorMemberId: access.workspaceMemberId,
      });
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_BONUS_CLOSE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-bonus-close',
  description:
    'Route: a manager closes a bonus month, freezing its figures, or reopens it.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_BONUS_CLOSE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
