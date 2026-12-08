import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { SPECIAL_DAY_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_HOLIDAYS_SAVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_HOLIDAYS_SAVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type SpecialDayRow } from '../types/special-day-row';
import { diffChangedFields } from '../utils/diff-changed-fields.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import {
  pickDefinedKeys,
  readOptionalRecordId,
} from '../utils/read-route-input.util';
import { validateHolidayInput } from '../utils/validate-holiday-input.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllSpecialDays } from './utils/list-all-special-days.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { restampHolidayRates } from './utils/restamp-holiday-rates.util';
import { writeActivityLog } from './utils/write-activity-log.util';

const HOLIDAY_INPUT_KEYS = ['name', 'date', 'multiplier', 'isActive'] as const;

const toHolidayRecord = (row: SpecialDayRow): Record<string, unknown> => ({
  name: row.name,
  date: row.date,
  multiplier: row.multiplier,
  isActive: row.isActive,
});

// A holiday is a specialDay of kind SPECIFIC on one date. There is no delete:
// switching it off (isActive false) keeps the row and the log. Saving over an
// old yearly row turns it into a dated one. The rows of the dates touched get
// the new rate stamp.
const handler = async (
  event: RoutePayload<Record<string, unknown>>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'SETTINGS_WRITE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const idInput = readOptionalRecordId(body.id);

    if (!idInput.ok) {
      return { success: false, error: 'Holiday id must be text.' };
    }

    const client = createAppClient();
    const holidays = await listAllSpecialDays(client);
    const existing =
      idInput.id === null
        ? null
        : (holidays.find((holiday) => holiday.id === idInput.id) ?? null);

    if (idInput.id !== null && existing === null) {
      return { success: false, error: 'Holiday not found.' };
    }

    const before = existing === null ? {} : toHolidayRecord(existing);
    const outcome = validateHolidayInput({
      ...before,
      ...pickDefinedKeys(body, HOLIDAY_INPUT_KEYS),
    });

    if (!outcome.ok) {
      return { success: false, error: outcome.error };
    }

    const isTakenByAnother = holidays.some(
      (holiday) =>
        holiday.id !== existing?.id &&
        holiday.isActive &&
        holiday.kind === 'SPECIFIC' &&
        holiday.date === outcome.data.date,
    );

    if (outcome.data.isActive && isTakenByAnother) {
      return {
        success: false,
        error: 'A holiday already exists on this date.',
      };
    }

    if (existing === null) {
      const { createSpecialDay } = (await client.mutation({
        createSpecialDay: {
          __args: { data: { ...outcome.data, kind: 'SPECIFIC' } },
          ...SPECIAL_DAY_SELECTION,
        },
      })) as { createSpecialDay: SpecialDayRow };

      await writeActivityLog(client, {
        actorMemberId: access.workspaceMemberId,
        action: 'HOLIDAY_CREATE',
        entity: 'specialDay',
        entityId: createSpecialDay.id,
        summary: `Added holiday ${outcome.data.date} x${outcome.data.multiplier}`,
        oldValue: null,
        newValue: outcome.data,
      });

      await restampHolidayRates({
        client,
        dates: [outcome.data.date],
        holidays: [...holidays, createSpecialDay],
      });

      return { success: true, holiday: createSpecialDay };
    }

    const { oldValue, newValue } = diffChangedFields(before, outcome.data);
    // A yearly row has no date, so converting one always changes at least that.
    const isYearly = existing.kind !== 'SPECIFIC';

    if (Object.keys(newValue).length === 0) {
      return { success: true, holiday: existing };
    }

    const { updateSpecialDay } = (await client.mutation({
      updateSpecialDay: {
        __args: {
          id: existing.id,
          data: isYearly
            ? { ...newValue, kind: 'SPECIFIC', month: null, day: null }
            : newValue,
        },
        ...SPECIAL_DAY_SELECTION,
      },
    })) as { updateSpecialDay: SpecialDayRow };

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'HOLIDAY_UPDATE',
      entity: 'specialDay',
      entityId: existing.id,
      summary: `Changed holiday ${outcome.data.date}: ${Object.keys(newValue).join(', ')}`,
      oldValue: isYearly ? { ...oldValue, kind: existing.kind } : oldValue,
      newValue: isYearly ? { ...newValue, kind: 'SPECIFIC' } : newValue,
    });

    await restampHolidayRates({
      client,
      dates: [
        ...(existing.kind === 'SPECIFIC' && existing.date !== null
          ? [existing.date]
          : []),
        outcome.data.date,
      ],
      holidays: holidays.map((holiday) =>
        holiday.id === existing.id ? updateSpecialDay : holiday,
      ),
    });

    return { success: true, holiday: updateSpecialDay };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_HOLIDAYS_SAVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-holidays-save',
  description:
    'Route: adds or edits a holiday date and its multiplier, 1.5 or 2 (Admin only).',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_HOLIDAYS_SAVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
