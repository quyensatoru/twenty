import { type ApiClient } from '../../types/api-client';
import { type AttendanceActionResult } from '../../types/attendance-action-result';
import { type AttendanceActionSource } from '../../types/attendance-action-source';
import { validateCheckIn } from '../../utils/validate-attendance-action.util';
import { fetchShift } from './fetch-shift.util';
import { readShiftSettings } from './read-shift-settings.util';
import { updateShift } from './update-shift.util';
import { writeActivityLog } from './write-activity-log.util';

// The actor is already authorized by the caller (the route, or the Mattermost
// command), so this only re-reads the shift, applies the rules and writes.
export const performCheckIn = async (
  client: ApiClient,
  {
    shiftId,
    actor,
    source,
  }: {
    shiftId: string;
    actor: { workspaceMemberId: string };
    source: AttendanceActionSource;
  },
): Promise<AttendanceActionResult> => {
  const shift = await fetchShift(client, shiftId);

  if (shift === null) {
    return { success: false, error: 'Shift not found.' };
  }

  const outcome = validateCheckIn({
    shift,
    settings: await readShiftSettings(client),
    now: new Date(),
  });

  if (!outcome.ok) {
    return { success: false, error: outcome.error, values: outcome.values };
  }

  const updated = await updateShift(client, shiftId, {
    ...outcome.patch,
    attendanceSource: source,
  });

  await writeActivityLog(client, {
    actorMemberId: actor.workspaceMemberId,
    action: 'CHECK_IN',
    entity: 'shift',
    entityId: shiftId,
    summary: `Checked in ${shift.templateCode ?? shift.name} ${shift.date} via ${source}`,
    oldValue: { status: shift.status, checkInAt: shift.checkInAt },
    newValue: { ...outcome.patch, source },
  });

  return { success: true, shift: updated };
};
