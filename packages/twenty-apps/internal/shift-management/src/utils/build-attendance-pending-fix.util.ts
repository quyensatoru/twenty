import { type AttendancePendingFix } from '../types/attendance-overview';
import { type AttendanceShiftRow } from '../types/attendance-shift-row';
import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftSettings } from '../types/shift-settings';
import { applyAttendanceEdit } from './apply-attendance-edit.util';
import { checkAttendanceEditable } from './validate-attendance-edit.util';

// The proposal as the drawer shows it, with the minutes the row would count
// once approved, read by the same derivation the approval writes.
export const toAttendancePendingFix = ({
  request,
  row,
  settings,
  includeReason,
}: {
  request: Pick<
    ShiftRequestRow,
    | 'id'
    | 'requesterId'
    | 'proposedCheckInAt'
    | 'proposedCheckOutAt'
    | 'reason'
    | 'createdAt'
  >;
  row: Pick<
    AttendanceShiftRow,
    | 'id'
    | 'status'
    | 'memberId'
    | 'startsAt'
    | 'endsAt'
    | 'checkInAt'
    | 'checkOutAt'
  >;
  settings: Pick<
    ShiftSettings,
    'lateAfterMinutes' | 'earlyCheckOutToleranceMinutes'
  >;
  includeReason: boolean;
}): AttendancePendingFix => {
  const editable = checkAttendanceEditable(row);
  const checkInAt = request.proposedCheckInAt ?? row.checkInAt;
  const checkOutAt = request.proposedCheckOutAt ?? row.checkOutAt;

  return {
    requestId: request.id,
    shiftId: row.id,
    requesterId: request.requesterId,
    proposedCheckInAt: request.proposedCheckInAt,
    proposedCheckOutAt: request.proposedCheckOutAt,
    proposedWorkingMinutes: editable.ok
      ? applyAttendanceEdit({
          shift: {
            status: row.status,
            startsAt: editable.startsAt,
            endsAt: editable.endsAt,
          },
          checkInAt,
          checkOutAt,
          settings,
        }).workingMinutes
      : null,
    reason: includeReason ? request.reason : null,
    createdAt: request.createdAt,
  };
};

type ReplyWait = {
  shiftIds: string[] | null;
  endedAt: string | null;
  endedBy: string | null;
};

// "Khớp Chatwoot": the last operator reply that ended a wait of this shift.
export const findLastCrispReplyAt = (
  waits: ReplyWait[],
  shiftId: string,
): string | null =>
  waits
    .filter(
      (wait): wait is ReplyWait & { endedAt: string } =>
        wait.endedBy === 'REPLY' &&
        wait.endedAt !== null &&
        (wait.shiftIds ?? []).includes(shiftId),
    )
    .map((wait) => wait.endedAt)
    .sort((left, right) => Date.parse(right) - Date.parse(left))[0] ?? null;
