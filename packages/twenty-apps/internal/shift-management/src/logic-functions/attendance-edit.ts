import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_ATTENDANCE_EDIT_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_ATTENDANCE_EDIT_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { applyAttendanceEdit } from '../utils/apply-attendance-edit.util';
import { readAttendancePunch } from '../utils/read-attendance-punch.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { getMonthOfIctDate } from '../utils/timesheet-month.util';
import {
  checkAttendanceEditable,
  hasPunchChange,
  validateAttendancePunches,
} from '../utils/validate-attendance-edit.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchShift } from './utils/fetch-shift.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { updateShift } from './utils/update-shift.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type EditBody = {
  shiftId?: unknown;
  checkInAt?: unknown;
  checkOutAt?: unknown;
};

// A manager sets the punches of any member's segment; an omitted punch keeps
// its value and null clears it. Status and minutes follow from the pair (so a
// forgotten check-out set to 24:00 becomes COMPLETED with the scheduled
// minutes) and the change is logged old to new (AC-3). The month's timesheet
// is not recomputed here: the manager recomputes it.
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

    if (typeof body.shiftId !== 'string' || body.shiftId.trim() === '') {
      return { success: false, error: 'shiftId is required.' };
    }

    const checkInInput = readAttendancePunch(body.checkInAt, 'checkInAt');

    if (!checkInInput.ok) {
      return {
        success: false,
        error: checkInInput.error,
        values: checkInInput.values,
      };
    }

    const checkOutInput = readAttendancePunch(body.checkOutAt, 'checkOutAt');

    if (!checkOutInput.ok) {
      return {
        success: false,
        error: checkOutInput.error,
        values: checkOutInput.values,
      };
    }

    const client = createAppClient();
    const shift = await fetchShift(client, body.shiftId);

    if (shift === null) {
      return { success: false, error: 'Shift not found.' };
    }

    const editable = checkAttendanceEditable(shift);

    if (!editable.ok) {
      return { success: false, error: editable.error };
    }

    if (await isMonthLocked(client, getMonthOfIctDate(shift.date))) {
      return {
        success: false,
        error: 'This month is locked. Unlock it before changing attendance.',
      };
    }

    const checkInAt =
      checkInInput.punch === undefined ? shift.checkInAt : checkInInput.punch;
    const checkOutAt =
      checkOutInput.punch === undefined
        ? shift.checkOutAt
        : checkOutInput.punch;
    const punches = validateAttendancePunches({
      checkInAt,
      checkOutAt,
      now: new Date(),
    });

    if (!punches.ok) {
      return { success: false, error: punches.error };
    }

    if (!hasPunchChange({ shift, checkInAt, checkOutAt })) {
      return { success: false, error: 'There is nothing to change.' };
    }

    const patch = applyAttendanceEdit({
      shift: { ...shift, startsAt: editable.startsAt, endsAt: editable.endsAt },
      checkInAt,
      checkOutAt,
      settings: await readShiftSettings(client),
    });
    const updated = await updateShift(client, shift.id, patch);

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'ATTENDANCE_EDIT',
      entity: 'shift',
      entityId: shift.id,
      summary: `Edited attendance of ${shift.templateCode ?? shift.name} ${shift.date}`,
      oldValue: {
        checkInAt: shift.checkInAt,
        checkOutAt: shift.checkOutAt,
        status: shift.status,
        workingMinutes: shift.workingMinutes,
        checkInLateMinutes: shift.checkInLateMinutes,
        attendanceSource: shift.attendanceSource,
        isManuallyEdited: shift.isManuallyEdited,
      },
      newValue: patch,
    });

    return { success: true, shift: updated };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_ATTENDANCE_EDIT_LOGIC_FUNCTION_UID,
  name: 'cs-shift-attendance-edit',
  description:
    "Route: a manager sets the check-in and check-out of a member's shift; logged old to new.",
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_ATTENDANCE_EDIT_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
