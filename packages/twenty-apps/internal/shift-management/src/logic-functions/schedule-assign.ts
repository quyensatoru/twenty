import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { SHIFT_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_SCHEDULE_ASSIGN_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_SCHEDULE_ASSIGN_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ShiftRow } from '../types/shift-row';
import { buildRegistrationShift } from '../utils/build-registration-shift.util';
import { isRealIsoDate } from '../utils/is-real-iso-date.util';
import { planAssignNotice } from '../utils/plan-schedule-notifications.util';
import { planVirtualFixedRows } from '../utils/plan-virtual-fixed-rows.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { isTemplateAllowedFor } from '../utils/registration-rows.util';
import { getMonthOfIctDate } from '../utils/timesheet-month.util';
import { addDaysToIsoDate } from '../utils/shift-calendar.util';
import { getTodayIct } from '../utils/shift-time.util';
import {
  getRegistrationWeek,
  getWeekStart,
} from '../utils/shift-week-window.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { validateScheduleAssign } from '../utils/validate-schedule-assign.util';
import { createAppClient } from './utils/create-app-client.util';
import { createShift } from './utils/create-shift.util';
import { ensureWeekShifts } from './utils/ensure-week-shifts.util';
import { fetchShiftMember } from './utils/fetch-shift-member.util';
import { fetchShiftTemplate } from './utils/fetch-shift-template.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { listActiveSpecialDays } from './utils/list-active-special-days.util';
import { listActiveTemplates } from './utils/list-active-templates.util';
import { listMemberWeekRows } from './utils/list-member-week-rows.util';
import { listShiftMembers } from './utils/list-shift-members.util';
import { listShiftsInRange } from './utils/list-shifts-in-range.util';
import { notify } from './utils/notify.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { writeActivityLog } from './utils/write-activity-log.util';

const LAST_DAY_OFFSET = 6;

type AssignBody = {
  shiftTemplateId?: unknown;
  date?: unknown;
  memberId?: unknown;
};

// "Gán CS": a manager puts an active member on a required slot nobody holds
// in full yet. The slot and the member's week are read right before the write,
// so an assign or claim that landed a moment earlier wins. Going over the
// weekend maximum only warns (manager override). An open piece of an existing
// row is assigned through the claim route instead.
const handler = async (
  event: RoutePayload<AssignBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const shiftTemplateId = readRequestText(body.shiftTemplateId);
    const memberId = readRequestText(body.memberId);

    if (shiftTemplateId === null) {
      return { success: false, error: 'shiftTemplateId is required.' };
    }

    if (memberId === null) {
      return { success: false, error: 'memberId is required.' };
    }

    if (!isRealIsoDate(body.date)) {
      return {
        success: false,
        error: 'date must be a date in the form YYYY-MM-DD.',
      };
    }

    const { date } = body;
    const client = createAppClient();
    const fetchedTemplate = await fetchShiftTemplate(client, shiftTemplateId);

    if (fetchedTemplate === null) {
      return { success: false, error: 'Shift template not found.' };
    }

    if (await isMonthLocked(client, getMonthOfIctDate(date))) {
      return {
        success: false,
        error: 'This month is locked. Unlock it before changing its shifts.',
      };
    }

    const template = {
      ...fetchedTemplate,
      fixedMemberIds: fetchedTemplate.fixedMemberIds ?? [],
      allowedMemberIds: fetchedTemplate.allowedMemberIds ?? [],
    };
    const now = new Date();
    const weekStart = getWeekStart(date);
    const registrationWeek = getRegistrationWeek(now);

    // Fixed rows must exist (or be planned) first, or the slot reads empty and
    // a fixed member later lands on top of this assign.
    if (
      weekStart >= getWeekStart(getTodayIct(now)) &&
      weekStart <= registrationWeek
    ) {
      await ensureWeekShifts(client, weekStart, now);
    }

    const [member, settings, weekRows, memberRows, holidays] =
      await Promise.all([
        fetchShiftMember(client, memberId),
        readShiftSettings(client),
        listShiftsInRange<ShiftRow>({
          client,
          fromDate: weekStart,
          toDate: addDaysToIsoDate(weekStart, LAST_DAY_OFFSET),
          selection: SHIFT_SELECTION,
        }),
        listMemberWeekRows({ client, memberId, date }),
        listActiveSpecialDays(client),
      ]);
    const [plannableTemplates, members] =
      weekStart > registrationWeek
        ? await Promise.all([
            listActiveTemplates(client),
            listShiftMembers(client),
          ])
        : [[], []];
    const plannedRows = planVirtualFixedRows({
      weekStarts: [weekStart],
      registrationWeek,
      templates: plannableTemplates,
      members,
      holidays,
      rows: weekRows,
      now,
    });
    const check = validateScheduleAssign({
      template,
      date,
      memberId,
      member,
      slotRows: [...weekRows, ...plannedRows].filter(
        (row) => row.shiftTemplateId === template.id && row.date === date,
      ),
      memberRows: [
        ...memberRows,
        ...plannedRows.filter((row) => row.memberId === memberId),
      ],
      settings,
      now,
    });

    if (!check.ok) {
      return {
        success: false,
        error: check.error.message,
        values: check.error.values,
      };
    }

    const created = await createShift(
      client,
      buildRegistrationShift({
        template,
        date,
        hours: undefined,
        memberId,
        source: 'MANAGER',
        holidays,
        now,
      }),
    );

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'SHIFT_ASSIGN',
      entity: 'shift',
      entityId: created.id,
      summary: `Assigned ${template.code} ${date} to member ${memberId}`,
      newValue: {
        memberId,
        startTime: created.startTime,
        endTime: created.endTime,
        exceedsWeekendMaximum: check.exceedsMaximum,
        isOutsideAllowedList: !isTemplateAllowedFor(template, memberId),
      },
    });

    // The row is final, so a failed notice must not fail the assign.
    const outcomes = await Promise.allSettled([
      notify(
        client,
        planAssignNotice({
          shift: created,
          memberId,
          actorMemberId: access.workspaceMemberId,
        }),
      ),
    ]);

    return {
      success: true,
      shift: created,
      warnings: check.warnings,
      exceedsMaximum: check.exceedsMaximum,
      notificationFailureCount: outcomes.filter(
        (outcome) => outcome.status === 'rejected',
      ).length,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_SCHEDULE_ASSIGN_LOGIC_FUNCTION_UID,
  name: 'cs-shift-schedule-assign',
  description:
    'Route: a manager assigns an active member to an empty required slot; logged, and the member is notified.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_SCHEDULE_ASSIGN_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
