import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_SETTINGS_SAVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_SETTING_NAME } from '../constants/shift-setting-name';
import { SHIFT_SETTINGS_SAVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { diffChangedFields } from '../utils/diff-changed-fields.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { validateSettingsInput } from '../utils/validate-settings-input.util';
import { type ApiClient } from '../types/api-client';
import { type ShiftSettingRow } from '../types/shift-setting-row';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShiftSettingRow } from './utils/fetch-shift-setting-row.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type SettingsSaveBody = { settings?: unknown };

// The first save on a fresh install creates the single row.
const saveSettingRow = async (
  client: ApiClient,
  row: ShiftSettingRow | null,
  data: Record<string, unknown>,
): Promise<string> => {
  if (row === null) {
    const { createShiftSetting } = (await client.mutation({
      createShiftSetting: {
        __args: { data: { name: SHIFT_SETTING_NAME, ...data } },
        id: true,
      },
    })) as { createShiftSetting: { id: string } };

    return createShiftSetting.id;
  }

  await client.mutation({
    updateShiftSetting: { __args: { id: row.id, data }, id: true },
  });

  return row.id;
};

// A partial save: only the keys sent change. An empty value stores null, which
// reads back as the default. The old value in the log is what the row stored,
// so null there means "was on the default".
const handler = async (
  event: RoutePayload<SettingsSaveBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'SETTINGS_WRITE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const outcome = validateSettingsInput(event.body?.settings);

    if (!outcome.ok) {
      return { success: false, error: outcome.error, values: outcome.values };
    }

    const client = createAppClient();
    const row = await fetchShiftSettingRow(client);
    const { oldValue, newValue } = diffChangedFields(row ?? {}, outcome.data);

    if (Object.keys(newValue).length > 0) {
      const entityId = await saveSettingRow(client, row, newValue);

      await writeActivityLog(client, {
        actorMemberId: access.workspaceMemberId,
        action: 'SETTINGS_UPDATE',
        entity: 'shiftSetting',
        entityId,
        summary: `Changed rules: ${Object.keys(newValue).join(', ')}`,
        oldValue,
        newValue,
      });
    }

    return { success: true, settings: await readShiftSettings(client) };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_SETTINGS_SAVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-settings-save',
  description: 'Route: saves the CS Shift rules (Admin only).',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_SETTINGS_SAVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
