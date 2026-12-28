import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_BONUS_MONTH_SAVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_BONUS_MONTH_SAVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type BonusMonthRow } from '../types/bonus-rows';
import { readErrorMessage } from '../utils/read-error-message.util';
import { resolveBonusConfig } from '../utils/resolve-bonus-config.util';
import { readTimesheetMonth } from '../utils/timesheet-month.util';
import {
  readBonusConfigPatch,
  readBonusMemberInputs,
} from '../utils/validate-bonus-month-input.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listBonusMonths } from './utils/list-bonus-months.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { saveBonusMonthRow } from './utils/save-bonus-month-row.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type MonthBody = { month?: unknown; config?: unknown; memberInputs?: unknown };

// The figures a manager types for a month: amounts, KPI and BC members (which
// hold for the later months too), and each member's FHRT and policy tick.
const handler = async (
  event: RoutePayload<MonthBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const monthRequest = readTimesheetMonth(body.month, null);

    if (!monthRequest.ok) {
      return { success: false, error: monthRequest.error };
    }

    const { month } = monthRequest;
    const client = createAppClient();
    const months = await listBonusMonths(client);
    const row = months.find((entry) => entry.month === month) ?? null;

    if (row !== null && row.closedAt !== null) {
      return {
        success: false,
        error: 'This month is closed. Reopen it to change it.',
      };
    }

    const data: Partial<Pick<BonusMonthRow, 'configPatch' | 'memberInputs'>> =
      {};

    if (body.config !== undefined) {
      const patch = readBonusConfigPatch(
        body.config,
        resolveBonusConfig(
          month,
          months
            .filter((entry) => entry.month !== month)
            .map((entry) => ({
              month: entry.month,
              patch: entry.configPatch ?? {},
            })),
        ),
      );

      if (!patch.ok) {
        return { success: false, error: patch.error };
      }

      data.configPatch = patch.value;
    }

    if (body.memberInputs !== undefined) {
      const inputs = readBonusMemberInputs(body.memberInputs);

      if (!inputs.ok) {
        return { success: false, error: inputs.error };
      }

      data.memberInputs = { ...row?.memberInputs, ...inputs.value };
    }

    if (Object.keys(data).length === 0) {
      return { success: false, error: 'There is nothing to save.' };
    }

    const entityId = await saveBonusMonthRow(client, { month, row, data });

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'BONUS_MONTH_SAVE',
      entity: 'bonusMonth',
      entityId,
      summary: `Changed the bonus figures of ${month}`,
      oldValue: {
        configPatch: row?.configPatch ?? null,
        memberInputs: row?.memberInputs ?? null,
      },
      newValue: data,
    });

    return { success: true };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_BONUS_MONTH_SAVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-bonus-month-save',
  description:
    'Route: a manager saves the bonus amounts, KPI and BC members of a month, and the FHRT of its members.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_BONUS_MONTH_SAVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
