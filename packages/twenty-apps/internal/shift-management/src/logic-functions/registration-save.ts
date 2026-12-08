import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_REGISTRATION_SAVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REGISTRATION_SAVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { diffRegistration } from '../utils/diff-registration.util';
import { parseDesiredSlots } from '../utils/parse-desired-slots.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readRegistrationRequest } from '../utils/read-registration-request.util';
import {
  readRowMinutes,
  splitMemberRows,
} from '../utils/registration-rows.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { getRegistrationDeadline } from '../utils/shift-week-window.util';
import { validateWeekRegistration } from '../utils/validate-week-registration.util';
import { createAppClient } from './utils/create-app-client.util';
import { applyRegistrationPlan } from './utils/apply-registration-plan.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchShiftMember } from './utils/fetch-shift-member.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { loadRegistrationWeek } from './utils/load-registration-week.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { recordWeekSubmission } from './utils/record-week-submission.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type SaveBody = { weekStart?: unknown; memberId?: unknown; slots?: unknown };

// `slots` is the member's whole week of registrable picks plus the locked
// fixed ones, echoed back as the form shows them. The week is rewritten to
// match: new slots become rows, dropped ones are cancelled (never deleted) and
// reported, and every save marks the week submitted.
const handler = async (
  event: RoutePayload<SaveBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const now = new Date();
    const request = readRegistrationRequest({
      weekStart: body.weekStart,
      memberId: body.memberId,
      access,
      defaultsToRegistrationWeek: false,
      now,
    });

    if (!request.ok) {
      return request.reason === 'FORBIDDEN'
        ? forbidden('You do not have permission to do this.')
        : { success: false, error: request.error };
    }

    const parsedSlots = parseDesiredSlots(body.slots);

    if (!parsedSlots.ok) {
      return { success: false, error: parsedSlots.error };
    }

    const { weekStart, memberId } = request;
    const desired = parsedSlots.slots;
    const client = createAppClient();

    if ((await fetchShiftMember(client, memberId)) === null) {
      return { success: false, error: 'This person is not a CS Shift member.' };
    }

    const { settings, templates, holidays, rows, submission } =
      await loadRegistrationWeek({ client, weekStart, memberId, now });
    const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
    const deadline = getRegistrationDeadline(
      weekStart,
      settings.registrationDeadlineTime,
    );
    const validation = validateWeekRegistration({
      member: { memberId },
      role: access.role,
      weekStart,
      templates,
      currentRows: rows,
      desired,
      settings,
      now,
      deadline,
    });

    if (validation.touchesLockedShift) {
      return forbidden(
        'Fixed shifts cannot be changed. Send a leave request instead.',
      );
    }

    if (validation.errors.length > 0) {
      return {
        success: false,
        error: 'The registration does not meet the rules.',
        errors: validation.errors,
        rules: validation.rules,
        totalMinutes: validation.totalMinutes,
        missingMinutes: validation.missingMinutes,
      };
    }

    const templatesById = new Map(
      templates.map((template) => [template.id, template]),
    );
    const { fixedRows, editableRows } = splitMemberRows({
      rows,
      memberId,
      templatesById,
    });
    const currentRows = [...fixedRows, ...editableRows];
    const actorMemberId = access.workspaceMemberId;
    const plan = diffRegistration({
      currentRows,
      desired,
      now,
      settings,
      actorMemberId,
    });
    const isOnBehalf = memberId !== actorMemberId;
    const memberName =
      (await fetchMemberNames(client, [memberId])).get(memberId) ?? null;
    const { changes, notificationFailureCount } = await applyRegistrationPlan({
      client,
      plan,
      templatesById,
      holidays,
      memberId,
      memberName,
      actorMemberId,
      isManager,
      notifyManagers: settings.notifyManagerOnCancel,
      now,
    });

    // A save after the deadline only gives hours back, so it does not make
    // the week "submitted" late.
    const isAfterDeadline = !isManager && now.getTime() > deadline.getTime();
    const savedSubmission = isAfterDeadline
      ? submission
      : await recordWeekSubmission({
          client,
          existing: submission,
          weekStart,
          memberId,
          memberName,
          now,
        });

    await writeActivityLog(client, {
      actorMemberId,
      action: isOnBehalf
        ? 'REGISTRATION_SAVE_FOR_MEMBER'
        : isAfterDeadline
          ? 'REGISTRATION_SAVE_AFTER_DEADLINE'
          : 'REGISTRATION_SAVE',
      entity: 'shiftWeekSubmission',
      entityId: savedSubmission?.id ?? `${weekStart}:${memberId}`,
      summary: `Saved the registration of week ${weekStart}${isOnBehalf ? ` for member ${memberId}` : ''}`,
      oldValue: {
        slots: currentRows.map((row) => ({
          templateId: row.shiftTemplateId,
          date: row.date,
          minutes: readRowMinutes(row),
        })),
      },
      newValue: { slots: desired },
    });

    for (const change of changes) {
      await writeActivityLog(client, {
        actorMemberId,
        action: change.action,
        entity: 'shift',
        entityId: change.rowId,
        summary: change.summary,
        oldValue: change.oldValue,
        newValue: change.newValue,
      });
    }

    return {
      success: true,
      weekStart,
      memberId,
      submittedAt: savedSubmission?.lastSubmittedAt ?? null,
      firstSubmittedAt: savedSubmission?.firstSubmittedAt ?? null,
      createdCount: plan.creates.length,
      extendedCount: plan.grows.length,
      shortenedCount: plan.shrinks.length,
      cancelledCount: plan.cancels.length,
      rules: validation.rules,
      totalMinutes: validation.totalMinutes,
      missingMinutes: validation.missingMinutes,
      notificationFailureCount,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REGISTRATION_SAVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-registration-save',
  description:
    "Route: saves one member's registration of one week, cancels dropped slots and tells managers.",
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REGISTRATION_SAVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
