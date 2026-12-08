import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_TEMPLATES_DELETE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_TEMPLATES_DELETE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { readErrorMessage } from '../utils/read-error-message.util';
import { toTemplateRecord } from '../utils/template-input.util';
import { validateTemplateDelete } from '../utils/validate-template-change.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShiftTemplate } from './utils/fetch-shift-template.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listFutureActiveShifts } from './utils/list-future-active-shifts.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type TemplatesDeleteBody = { id?: string };

// A template that future shifts still use cannot go (edge 5); switching it off
// is the way to retire it. Past shifts keep their own code and name, so the
// delete never rewrites history.
const handler = async (
  event: RoutePayload<TemplatesDeleteBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'SETTINGS_WRITE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const id = event.body?.id;

    if (typeof id !== 'string' || id.trim().length === 0) {
      return { success: false, error: 'Template id is required.' };
    }

    const client = createAppClient();
    const template = await fetchShiftTemplate(client, id);

    if (template === null) {
      return { success: false, error: 'Template not found.' };
    }

    const futureShifts = await listFutureActiveShifts({
      client,
      now: new Date(),
      shiftTemplateId: id,
    });
    const outcome = validateTemplateDelete({
      futureActiveShiftCount: futureShifts.length,
    });

    if (!outcome.ok) {
      // `values` lets the front word the count (edge 5) through the catalog.
      return {
        success: false,
        error: outcome.error,
        values: { count: futureShifts.length },
        futureActiveShiftCount: futureShifts.length,
      };
    }

    await client.mutation({
      deleteShiftTemplate: { __args: { id }, id: true },
    });

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'TEMPLATE_DELETE',
      entity: 'shiftTemplate',
      entityId: id,
      summary: `Deleted template ${template.code}`,
      oldValue: toTemplateRecord(template),
      newValue: null,
    });

    return { success: true };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_TEMPLATES_DELETE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-templates-delete',
  description:
    'Route: deletes a shift template that no future shift uses (Admin only).',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_TEMPLATES_DELETE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
