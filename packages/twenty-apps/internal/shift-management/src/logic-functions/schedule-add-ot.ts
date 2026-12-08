import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_SCHEDULE_ADD_OT_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_SCHEDULE_ADD_OT_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { buildOtShift } from '../utils/build-ot-shift.util';
import { isRealIsoDate } from '../utils/is-real-iso-date.util';
import { planOtNotice } from '../utils/plan-schedule-notifications.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { getMonthOfIctDate } from '../utils/timesheet-month.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { validateScheduleOt } from '../utils/validate-schedule-ot.util';
import { createAppClient } from './utils/create-app-client.util';
import { createShift } from './utils/create-shift.util';
import { fetchShiftMember } from './utils/fetch-shift-member.util';
import { fetchShiftTemplate } from './utils/fetch-shift-template.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { listActiveSpecialDays } from './utils/list-active-special-days.util';
import { listMemberWeekRows } from './utils/list-member-week-rows.util';
import { notify } from './utils/notify.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type AddOtBody = {
  memberId?: unknown;
  date?: unknown;
  startTime?: unknown;
  endTime?: unknown;
  shiftTemplateId?: unknown;
};

// "Thêm ca OT": a manager plans an OT segment for a member, inside one ICT
// day and not overlapping their own live rows. OT never counts toward the
// weekly rules; a holiday multiplier is stamped like on any other row.
const handler = async (
  event: RoutePayload<AddOtBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const memberId = readRequestText(body.memberId);

    if (memberId === null) {
      return { success: false, error: 'memberId is required.' };
    }

    const isTemplateGiven =
      body.shiftTemplateId !== undefined &&
      body.shiftTemplateId !== null &&
      body.shiftTemplateId !== '';
    const shiftTemplateId = readRequestText(body.shiftTemplateId);

    if (isTemplateGiven && shiftTemplateId === null) {
      return { success: false, error: 'shiftTemplateId must be text.' };
    }

    const client = createAppClient();
    const template =
      shiftTemplateId === null
        ? null
        : await fetchShiftTemplate(client, shiftTemplateId);

    if (shiftTemplateId !== null && template === null) {
      return { success: false, error: 'Shift template not found.' };
    }

    const now = new Date();
    const [member, memberRows] = await Promise.all([
      fetchShiftMember(client, memberId),
      isRealIsoDate(body.date)
        ? listMemberWeekRows({ client, memberId, date: body.date })
        : Promise.resolve([]),
    ]);
    const check = validateScheduleOt({
      memberId,
      member,
      date: body.date,
      startTime: body.startTime,
      endTime: body.endTime,
      template,
      memberRows,
      now,
    });

    if (!check.ok) {
      return {
        success: false,
        error: check.error.message,
        values: check.error.values,
      };
    }

    if (await isMonthLocked(client, getMonthOfIctDate(check.date))) {
      return {
        success: false,
        error: 'This month is locked. Unlock it before changing its shifts.',
      };
    }

    const draft = buildOtShift({
      template,
      memberId,
      date: check.date,
      startTime: check.startTime,
      endTime: check.endTime,
      startsAt: check.startsAt,
      endsAt: check.endsAt,
      holidays: await listActiveSpecialDays(client),
      now,
    });
    const created = await createShift(client, draft);

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'SHIFT_ADD_OT',
      entity: 'shift',
      entityId: created.id,
      summary: `Added OT ${draft.startTime}-${draft.endTime} on ${draft.date} for member ${memberId}`,
      newValue: {
        memberId,
        shiftTemplateId: draft.shiftTemplateId,
        startTime: draft.startTime,
        endTime: draft.endTime,
        rateMultiplier: draft.rateMultiplier,
      },
    });

    const outcomes = await Promise.allSettled([
      notify(
        client,
        planOtNotice({
          shift: created,
          memberId,
          rateMultiplier: draft.rateMultiplier ?? 1,
          actorMemberId: access.workspaceMemberId,
        }),
      ),
    ]);

    return {
      success: true,
      shift: created,
      notificationFailureCount: outcomes.filter(
        (outcome) => outcome.status === 'rejected',
      ).length,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_SCHEDULE_ADD_OT_LOGIC_FUNCTION_UID,
  name: 'cs-shift-schedule-add-ot',
  description:
    'Route: a manager adds an OT segment for a member; logged, and the member is notified.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_SCHEDULE_ADD_OT_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
