import { type ApiClient } from '../../types/api-client';
import { type AttendanceActionResult } from '../../types/attendance-action-result';
import { type AttendanceActionSource } from '../../types/attendance-action-source';
import { validateCheckOut } from '../../utils/validate-attendance-action.util';
import { fetchShift } from './fetch-shift.util';
import { readShiftSettings } from './read-shift-settings.util';
import { updateShift } from './update-shift.util';
import { writeActivityLog } from './write-activity-log.util';

// The actor is already authorized by the caller (the route, or the Mattermost
// command), so this only re-reads the shift, applies the rules and writes.
export const performCheckOut = async (
  client: ApiClient,
  {
    shiftId,
    actor,
    source,
    crispNotesConfirmed,
    handoverNote,
    skipCrispNoteGate = false,
  }: {
    shiftId: string;
    actor: { workspaceMemberId: string };
    source: AttendanceActionSource;
    crispNotesConfirmed: boolean;
    handoverNote: string | null;
    skipCrispNoteGate?: boolean;
  },
): Promise<AttendanceActionResult> => {
  const shift = await fetchShift(client, shiftId);

  if (shift === null) {
    return { success: false, error: 'Shift not found.' };
  }

  const outcome = validateCheckOut({
    shift,
    settings: await readShiftSettings(client),
    now: new Date(),
    crispNotesConfirmed,
    handoverNote,
    skipCrispNoteGate,
  });

  if (!outcome.ok) {
    return { success: false, error: outcome.error, values: outcome.values };
  }

  const updated = await updateShift(client, shiftId, outcome.patch);

  await writeActivityLog(client, {
    actorMemberId: actor.workspaceMemberId,
    action: 'CHECK_OUT',
    entity: 'shift',
    entityId: shiftId,
    summary: `Checked out ${shift.templateCode ?? shift.name} ${shift.date} via ${source}`,
    oldValue: { status: shift.status, checkOutAt: shift.checkOutAt },
    newValue: { ...outcome.patch, source },
  });

  return { success: true, shift: updated };
};
