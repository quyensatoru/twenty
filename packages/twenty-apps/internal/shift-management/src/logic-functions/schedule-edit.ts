import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { SHIFT_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_SCHEDULE_EDIT_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_SCHEDULE_EDIT_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ShiftRow } from '../types/shift-row';
import { isRealIsoDate } from '../utils/is-real-iso-date.util';
import { planEditNotices } from '../utils/plan-schedule-notifications.util';
import { planVirtualFixedRows } from '../utils/plan-virtual-fixed-rows.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { resolveRateMultiplier } from '../utils/resolve-rate-multiplier.util';
import { getTodayIct } from '../utils/shift-time.util';
import {
  getRegistrationWeek,
  getWeekStart,
} from '../utils/shift-week-window.util';
import { getMonthOfIctDate } from '../utils/timesheet-month.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { validateScheduleEdit } from '../utils/validate-schedule-edit.util';
import { createAppClient } from './utils/create-app-client.util';
import { ensureWeekShifts } from './utils/ensure-week-shifts.util';
import { fetchShift } from './utils/fetch-shift.util';
import { fetchShiftMember } from './utils/fetch-shift-member.util';
import { fetchShiftTemplate } from './utils/fetch-shift-template.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { listActiveSpecialDays } from './utils/list-active-special-days.util';
import { listActiveTemplates } from './utils/list-active-templates.util';
import { listMemberWeekRows } from './utils/list-member-week-rows.util';
import { listShiftMembers } from './utils/list-shift-members.util';
import { listShiftRequests } from './utils/list-shift-requests.util';
import { listShiftsInRange } from './utils/list-shifts-in-range.util';
import { notify } from './utils/notify.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { updateShift } from './utils/update-shift.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type EditBody = {
  shiftId?: unknown;
  memberId?: unknown;
  shiftTemplateId?: unknown;
  date?: unknown;
  startTime?: unknown;
  endTime?: unknown;
};

const listDayRows = (
  client: ReturnType<typeof createAppClient>,
  date: string,
): Promise<ShiftRow[]> =>
  listShiftsInRange<ShiftRow>({
    client,
    fromDate: date,
    toDate: date,
    selection: SHIFT_SELECTION,
  });

// "Sửa ca": a manager changes a shift that has not started (its CS, slot,
// day or hours) or takes the CS off it. The row is edited in place, so a
// fixed row keeps its generationKey and is never generated again; one that
// changes hands becomes a manager row the fixed refill leaves alone. Taking
// the CS off cancels the row without its CS, so the slot reads as plainly
// empty rather than as that CS's cancel (the log keeps who it was).
const handler = async (
  event: RoutePayload<EditBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const shiftId = readRequestText(body.shiftId);

    if (shiftId === null) {
      return { success: false, error: 'shiftId is required.' };
    }

    const memberId =
      body.memberId === null ? null : readRequestText(body.memberId);

    if (body.memberId !== null && memberId === null) {
      return {
        success: false,
        error: 'memberId is required, or null to take the CS off.',
      };
    }

    const client = createAppClient();
    const shift = await fetchShift(client, shiftId);

    if (shift === null) {
      return { success: false, error: 'Shift not found.' };
    }

    const isRemove = memberId === null;
    const targetDate = isRemove ? shift.date : body.date;
    const templateId =
      shift.source === 'OT'
        ? shift.shiftTemplateId
        : readRequestText(body.shiftTemplateId);
    const fetchedTemplate =
      isRemove || templateId === null
        ? null
        : await fetchShiftTemplate(client, templateId);

    if (!isRemove && templateId !== null && fetchedTemplate === null) {
      return { success: false, error: 'Shift template not found.' };
    }

    const lockedDates = [
      shift.date,
      ...(isRealIsoDate(targetDate) ? [targetDate] : []),
    ];

    for (const date of lockedDates) {
      if (await isMonthLocked(client, getMonthOfIctDate(date))) {
        return {
          success: false,
          error: 'This month is locked. Unlock it before changing its shifts.',
        };
      }
    }

    const now = new Date();
    const slotDate = isRealIsoDate(targetDate) ? targetDate : shift.date;
    const weekStart = getWeekStart(slotDate);
    const registrationWeek = getRegistrationWeek(now);

    // Fixed rows of the target week must exist first, or its slot reads empty.
    if (
      !isRemove &&
      weekStart >= getWeekStart(getTodayIct(now)) &&
      weekStart <= registrationWeek
    ) {
      await ensureWeekShifts(client, weekStart, now);
    }

    const [
      openRequests,
      shiftDayRows,
      targetDayRows,
      member,
      memberRows,
      holidays,
      settings,
    ] = await Promise.all([
      listShiftRequests(client, [
        { status: { in: ['PENDING', 'OPEN_FOR_COVER'] } },
        {
          or: [
            { shiftId: { eq: shift.id } },
            { swapShiftId: { eq: shift.id } },
          ],
        },
      ]),
      listDayRows(client, shift.date),
      listDayRows(client, slotDate),
      memberId === null ? null : fetchShiftMember(client, memberId),
      memberId === null
        ? []
        : listMemberWeekRows({ client, memberId, date: slotDate }),
      listActiveSpecialDays(client),
      readShiftSettings(client),
    ]);
    const [plannableTemplates, members] =
      !isRemove && weekStart > registrationWeek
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
      rows: targetDayRows,
      now,
    });
    const template =
      fetchedTemplate === null
        ? null
        : {
            ...fetchedTemplate,
            allowedMemberIds: fetchedTemplate.allowedMemberIds ?? [],
          };
    const check = validateScheduleEdit({
      shift,
      target: {
        memberId,
        date: targetDate,
        startTime: body.startTime,
        endTime: body.endTime,
      },
      template,
      member,
      slotRows: [...targetDayRows, ...plannedRows].filter(
        (row) =>
          row.id !== shift.id &&
          template !== null &&
          row.shiftTemplateId === template.id,
      ),
      memberRows: [
        ...memberRows,
        ...plannedRows.filter((row) => row.memberId === memberId),
      ].filter((row) => row.id !== shift.id),
      hasOpenRequest: openRequests.length > 0,
      isSplit:
        shift.originShiftId !== null ||
        shiftDayRows.some((row) => row.originShiftId === shift.id),
      isHoliday:
        isRealIsoDate(targetDate) &&
        resolveRateMultiplier(holidays, targetDate) > 1,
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

    const before = {
      memberId: shift.memberId,
      shiftTemplateId: shift.shiftTemplateId,
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      source: shift.source,
    };

    if (check.kind === 'REMOVE') {
      const removed = await updateShift(client, shift.id, {
        status: 'CANCELLED',
        memberId: null,
        cancelledAt: now.toISOString(),
        cancelledById: access.workspaceMemberId,
        cancelledViaRequest: false,
        isLateCancel: false,
        cancelCategory: 'OTHER',
        cancelReason: 'Removed from the shift by a manager',
      });

      await writeActivityLog(client, {
        actorMemberId: access.workspaceMemberId,
        action: 'SHIFT_REMOVE',
        entity: 'shift',
        entityId: shift.id,
        summary: `Took member ${shift.memberId} off ${shift.templateCode ?? ''} ${shift.date}`,
        oldValue: before,
        newValue: { status: 'CANCELLED' },
      });

      const outcomes = await Promise.allSettled(
        planEditNotices({
          before: { ...shift, memberId: shift.memberId ?? '' },
          after: null,
          actorMemberId: access.workspaceMemberId,
          now,
        }).map((notice) => notify(client, notice)),
      );

      return {
        success: true,
        shift: removed,
        warnings: [],
        notificationFailureCount: outcomes.filter(
          (outcome) => outcome.status === 'rejected',
        ).length,
      };
    }

    const isNewMember = memberId !== shift.memberId;
    const rateMultiplier = resolveRateMultiplier(holidays, check.date);
    const code = template?.code ?? shift.templateCode ?? '';
    const updated = await updateShift(client, shift.id, {
      name: `${code} ${check.date}`,
      memberId,
      shiftTemplateId: template?.id ?? shift.shiftTemplateId,
      templateCode: template?.code ?? shift.templateCode,
      templateName: template?.name ?? shift.templateName,
      date: check.date,
      startTime: check.startTime,
      endTime: check.endTime,
      startsAt: check.startsAt,
      endsAt: check.endsAt,
      rateMultiplier: rateMultiplier > 1 ? rateMultiplier : null,
      source: isNewMember && shift.source !== 'OT' ? 'MANAGER' : shift.source,
    });

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'SHIFT_EDIT',
      entity: 'shift',
      entityId: shift.id,
      summary: `Edited ${shift.templateCode ?? ''} ${shift.date} of member ${shift.memberId}`,
      oldValue: before,
      newValue: {
        memberId: updated.memberId,
        shiftTemplateId: updated.shiftTemplateId,
        date: updated.date,
        startTime: updated.startTime,
        endTime: updated.endTime,
        source: updated.source,
      },
    });

    const outcomes = await Promise.allSettled(
      planEditNotices({
        before: { ...shift, memberId: shift.memberId ?? '' },
        after: { ...updated, memberId: memberId ?? '' },
        actorMemberId: access.workspaceMemberId,
        now,
      }).map((notice) => notify(client, notice)),
    );

    return {
      success: true,
      shift: updated,
      warnings: check.warnings,
      notificationFailureCount: outcomes.filter(
        (outcome) => outcome.status === 'rejected',
      ).length,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_SCHEDULE_EDIT_LOGIC_FUNCTION_UID,
  name: 'cs-shift-schedule-edit',
  description:
    'Route: a manager changes the CS, slot, day or hours of a shift that has not started, or takes the CS off it; logged, and the CS are notified.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_SCHEDULE_EDIT_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
