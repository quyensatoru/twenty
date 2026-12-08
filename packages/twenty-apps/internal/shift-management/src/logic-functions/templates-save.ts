import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { SHIFT_TEMPLATE_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_TEMPLATES_SAVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_TEMPLATES_SAVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { diffChangedFields } from '../utils/diff-changed-fields.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import {
  pickDefinedKeys,
  readOptionalRecordId,
} from '../utils/read-route-input.util';
import {
  TEMPLATE_INPUT_KEYS,
  toTemplateRecord,
} from '../utils/template-input.util';
import { validateTemplateInput } from '../utils/validate-template-change.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShiftTemplate } from './utils/fetch-shift-template.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

// Creates a template, or edits the one named by `id`; an edit may send only the
// columns that change. Existing shift rows are never touched: each snapshots
// its own times when it is created (edge 4), so a new time applies from the
// next week generated.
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
      return { success: false, error: 'Template id must be text.' };
    }

    const client = createAppClient();
    const existing =
      idInput.id === null ? null : await fetchShiftTemplate(client, idInput.id);

    if (idInput.id !== null && existing === null) {
      return { success: false, error: 'Template not found.' };
    }

    const before = existing === null ? {} : toTemplateRecord(existing);
    const outcome = validateTemplateInput({
      ...before,
      ...pickDefinedKeys(body, TEMPLATE_INPUT_KEYS),
    });

    if (!outcome.ok) {
      return { success: false, error: outcome.error, values: outcome.values };
    }

    const { oldValue, newValue } = diffChangedFields(before, outcome.data);

    if (existing !== null && Object.keys(newValue).length === 0) {
      return {
        success: true,
        template: {
          ...existing,
          fixedMemberIds: existing.fixedMemberIds ?? [],
          allowedMemberIds: existing.allowedMemberIds ?? [],
        },
      };
    }

    if (existing === null) {
      const { createShiftTemplate } = (await client.mutation({
        createShiftTemplate: {
          __args: { data: outcome.data },
          ...SHIFT_TEMPLATE_SELECTION,
        },
      })) as { createShiftTemplate: ShiftTemplateRow };

      await writeActivityLog(client, {
        actorMemberId: access.workspaceMemberId,
        action: 'TEMPLATE_CREATE',
        entity: 'shiftTemplate',
        entityId: createShiftTemplate.id,
        summary: `Created template ${outcome.data.code}`,
        oldValue: null,
        newValue: outcome.data,
      });

      return { success: true, template: createShiftTemplate };
    }

    const { updateShiftTemplate } = (await client.mutation({
      updateShiftTemplate: {
        __args: { id: existing.id, data: newValue },
        ...SHIFT_TEMPLATE_SELECTION,
      },
    })) as { updateShiftTemplate: ShiftTemplateRow };

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'TEMPLATE_UPDATE',
      entity: 'shiftTemplate',
      entityId: existing.id,
      summary: `Changed template ${outcome.data.code}: ${Object.keys(newValue).join(', ')}`,
      oldValue,
      newValue,
    });

    return { success: true, template: updateShiftTemplate };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_TEMPLATES_SAVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-templates-save',
  description:
    'Route: creates or edits a shift template (Admin only). Existing shifts keep their times.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_TEMPLATES_SAVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
