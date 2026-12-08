import { defineLogicFunction } from 'twenty-sdk/define';

import { CS_SHIFT_SEED_DEFAULTS_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_SETTING_NAME } from '../constants/shift-setting-name';
import { SHIFT_SEED_DEFAULTS_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { planDefaultSeed } from '../utils/plan-default-seed.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShiftSettingRow } from './utils/fetch-shift-setting-row.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllShiftTemplates } from './utils/list-all-shift-templates.util';
import { listAllSpecialDays } from './utils/list-all-special-days.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

// Adds what is missing and nothing else: an existing template, holiday or
// settings row is never edited or deleted, and the old SAE templates stay as
// they are (DEPLOY covers switching them off). Safe to press twice.
const handler = async (
  _event: unknown,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'SETTINGS_WRITE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const client = createAppClient();
    const [templates, holidays, settingRow] = await Promise.all([
      listAllShiftTemplates(client),
      listAllSpecialDays(client),
      fetchShiftSettingRow(client),
    ]);
    const plan = planDefaultSeed({
      existingTemplateCodes: templates.map((template) => template.code),
      existingHolidayDates: holidays.flatMap((holiday) =>
        holiday.date === null ? [] : [holiday.date],
      ),
      hasSettingRow: settingRow !== null,
    });

    for (const template of plan.templates) {
      await client.mutation({
        createShiftTemplate: {
          __args: {
            data: {
              ...template,
              isActive: true,
              fixedMemberIds: [],
              allowedMemberIds: [],
            },
          },
          id: true,
        },
      });
    }

    for (const holiday of plan.holidays) {
      await client.mutation({
        createSpecialDay: {
          __args: {
            data: { ...holiday, kind: 'SPECIFIC', isActive: true },
          },
          id: true,
        },
      });
    }

    if (plan.createSettingRow) {
      await client.mutation({
        createShiftSetting: {
          __args: { data: { name: SHIFT_SETTING_NAME } },
          id: true,
        },
      });
    }

    const created = {
      templates: plan.templates.length,
      holidays: plan.holidays.length,
      settingRows: plan.createSettingRow ? 1 : 0,
    };

    if (created.templates + created.holidays + created.settingRows > 0) {
      await writeActivityLog(client, {
        actorMemberId: access.workspaceMemberId,
        action: 'SEED_DEFAULTS',
        entity: 'seed',
        entityId: 'defaults',
        summary: `Seeded ${created.templates} templates, ${created.holidays} holidays, ${created.settingRows} settings row`,
        oldValue: null,
        newValue: {
          templateCodes: plan.templates.map((template) => template.code),
          holidayDates: plan.holidays.map((holiday) => holiday.date),
          settingRows: created.settingRows,
        },
      });
    }

    return { success: true, created };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_SEED_DEFAULTS_LOGIC_FUNCTION_UID,
  name: 'cs-shift-seed-defaults',
  description:
    'Route: adds the default shift templates, holidays and settings row that are missing (Admin only).',
  timeoutSeconds: 120,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_SEED_DEFAULTS_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
