import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_ATTENDANCE_ADD_MANUAL_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_ATTENDANCE_ADD_MANUAL_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { applyAttendanceEdit } from '../utils/apply-attendance-edit.util';
import { buildRegistrationShift } from '../utils/build-registration-shift.util';
import { isRealIsoDate } from '../utils/is-real-iso-date.util';
import { readAttendancePunch } from '../utils/read-attendance-punch.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readManualSegmentHours } from '../utils/read-manual-segment-hours.util';
import { getMonthOfIctDate } from '../utils/timesheet-month.util';
import { validateAttendancePunches } from '../utils/validate-attendance-edit.util';
import { createAppClient } from './utils/create-app-client.util';
import { createShift } from './utils/create-shift.util';
import { fetchShiftMember } from './utils/fetch-shift-member.util';
import { fetchShiftTemplate } from './utils/fetch-shift-template.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { listActiveSpecialDays } from './utils/list-active-special-days.util';
import { listShiftsOnSlot } from './utils/list-shifts-on-slot.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type AddManualBody = {
  memberId?: unknown;
  shiftTemplateId?: unknown;
  date?: unknown;
  hours?: unknown;
  checkInAt?: unknown;
  checkOutAt?: unknown;
};

// A record for a segment the member worked without a row (an unregistered
// cover or OT): the shift is created for them on the template's window with
// the punches already on it, marked as a manager's entry. A check-out may
// still be missing, which leaves the member to check out themselves.
const handler = async (
  event: RoutePayload<AddManualBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};

    if (typeof body.memberId !== 'string' || body.memberId.trim() === '') {
      return { success: false, error: 'memberId is required.' };
    }

    if (
      typeof body.shiftTemplateId !== 'string' ||
      body.shiftTemplateId.trim() === ''
    ) {
      return { success: false, error: 'shiftTemplateId is required.' };
    }

    if (!isRealIsoDate(body.date)) {
      return {
        success: false,
        error: 'date must be a date in the form YYYY-MM-DD.',
      };
    }

    if (
      body.hours !== undefined &&
      body.hours !== null &&
      (typeof body.hours !== 'number' || !Number.isFinite(body.hours))
    ) {
      return { success: false, error: 'hours must be a number.' };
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

    const checkInAt = checkInInput.punch ?? null;
    const checkOutAt = checkOutInput.punch ?? null;

    if (checkInAt === null) {
      return { success: false, error: 'checkInAt is required.' };
    }

    const now = new Date();
    const punches = validateAttendancePunches({ checkInAt, checkOutAt, now });

    if (!punches.ok) {
      return { success: false, error: punches.error };
    }

    const { memberId, shiftTemplateId, date } = body;
    const client = createAppClient();

    if (await isMonthLocked(client, getMonthOfIctDate(date))) {
      return {
        success: false,
        error: 'This month is locked. Unlock it before changing attendance.',
      };
    }

    if ((await fetchShiftMember(client, memberId)) === null) {
      return { success: false, error: 'This person is not a CS Shift member.' };
    }

    const template = await fetchShiftTemplate(client, shiftTemplateId);

    if (template === null) {
      return { success: false, error: 'Shift template not found.' };
    }

    const segmentHours = readManualSegmentHours({
      template,
      date,
      hours: typeof body.hours === 'number' ? body.hours : undefined,
    });

    if (!segmentHours.ok) {
      return {
        success: false,
        error: segmentHours.error,
        values: segmentHours.values,
      };
    }

    const slotRows = await listShiftsOnSlot({ client, date, shiftTemplateId });

    if (
      slotRows.some(
        (row) => row.memberId === memberId && row.status !== 'CANCELLED',
      )
    ) {
      return {
        success: false,
        error:
          'This person already has this shift on that day. Edit the existing record instead.',
      };
    }

    const segment = buildRegistrationShift({
      template,
      date,
      hours: segmentHours.hours,
      memberId,
      source: 'MANAGER',
      holidays: await listActiveSpecialDays(client),
      now,
    });
    const patch = applyAttendanceEdit({
      shift: segment,
      checkInAt,
      checkOutAt,
      settings: await readShiftSettings(client),
    });
    const created = await createShift(client, { ...segment, ...patch });

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'ATTENDANCE_ADD',
      entity: 'shift',
      entityId: created.id,
      summary: `Added attendance of ${template.code} ${date}`,
      newValue: { memberId, ...patch },
    });

    return { success: true, shift: created };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_ATTENDANCE_ADD_MANUAL_LOGIC_FUNCTION_UID,
  name: 'cs-shift-attendance-add-manual',
  description:
    'Route: a manager adds an attendance record for a member who worked a segment without a row.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_ATTENDANCE_ADD_MANUAL_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
