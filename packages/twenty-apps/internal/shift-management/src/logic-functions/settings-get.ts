import { defineLogicFunction } from 'twenty-sdk/define';

import { CS_SHIFT_SETTINGS_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_SETTINGS_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { buildMemberEntries } from '../utils/build-member-entries.util';
import { mergeShiftSettings } from '../utils/merge-shift-settings.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShiftSettingRow } from './utils/fetch-shift-setting-row.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listAllShiftTemplates } from './utils/list-all-shift-templates.util';
import { listAllSpecialDays } from './utils/list-all-special-days.util';
import { listShiftMembers } from './utils/list-shift-members.util';
import { listWorkspaceMembers } from './utils/list-workspace-members.util';
import { readConnectionStatus } from './utils/read-connection-status.util';
import { readShiftAccess } from './utils/read-shift-access.util';

// Everything the Settings tab shows, in one call. `workspaceMembers` is the
// picker for adding a member who has no row yet. `connections` carries only
// booleans and sync times, never a variable value.
const handler = async (
  _event: unknown,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const client = createAppClient();
    const [settingRow, templates, holidays, memberRows, workspaceMembers] =
      await Promise.all([
        fetchShiftSettingRow(client),
        listAllShiftTemplates(client),
        listAllSpecialDays(client),
        listShiftMembers(client),
        listWorkspaceMembers(client),
      ]);
    const connections = await readConnectionStatus(settingRow);

    return {
      success: true,
      settings: mergeShiftSettings(settingRow),
      templates,
      holidays,
      members: buildMemberEntries(memberRows, workspaceMembers),
      workspaceMembers,
      connections,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_SETTINGS_LOGIC_FUNCTION_UID,
  name: 'cs-shift-settings',
  description:
    'Route: shift templates, rules, holidays, members and connection status for the Settings tab.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_SETTINGS_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
