import { type RequestMessage } from '../types/request-message';
import { type ShiftRow } from '../types/shift-row';
import { isActiveAssignment, readRowMinutes } from './registration-rows.util';
import { getWeekStart } from './shift-week-window.util';
import {
  checkAttendanceEditable,
  validateAttendancePunches,
} from './validate-attendance-edit.util';

export type CreatableRequestType = 'LEAVE' | 'SWAP' | 'ATTENDANCE_FIX';

export type RequestCheck = { ok: true } | { ok: false; error: RequestMessage };

const MINUTES_PER_HOUR = 60;
const CREATABLE_TYPES: readonly string[] = ['LEAVE', 'SWAP', 'ATTENDANCE_FIX'];
const COVER_MODES: readonly string[] = ['OPEN_TEAM', 'ARRANGED'];

const fail = (message: string): RequestCheck => ({
  ok: false,
  error: { message },
});

// One open request per shift and requester; claims go through their own route.
// A second attendance fix gets its own reason, since the CS may not see the
// first one on My shift.
export const checkNoOpenRequest = ({
  type,
  openRequests,
}: {
  type: CreatableRequestType;
  openRequests: { requestType: string | null }[];
}): RequestCheck => {
  const blocking = openRequests.filter(
    (request) => request.requestType !== 'CLAIM',
  );

  if (blocking.length === 0) {
    return { ok: true };
  }

  return type === 'ATTENDANCE_FIX' &&
    blocking.some((request) => request.requestType === 'ATTENDANCE_FIX')
    ? fail('An attendance fix for this shift is already waiting for approval.')
    : fail('This shift already has a pending request.');
};

// A claim is not created here: it goes through the claim route.
export const readCreatableRequestType = (
  value: unknown,
): CreatableRequestType | null =>
  typeof value === 'string' && CREATABLE_TYPES.includes(value)
    ? (value as CreatableRequestType)
    : null;

export const readRequestText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

const isUpcoming = (shift: ShiftRow, now: Date): boolean =>
  shift.status === 'UPCOMING' &&
  shift.startsAt !== null &&
  Date.parse(shift.startsAt) > now.getTime();

// The LATE state: the shift began and nobody checked in. A leave on it is a
// late cancel (spec 5.1 "Không vào được ca này").
export const isStartedWithoutCheckIn = (
  shift: Pick<ShiftRow, 'status' | 'checkInAt' | 'startsAt' | 'endsAt'>,
  now: Date,
): boolean =>
  shift.status === 'UPCOMING' &&
  shift.checkInAt === null &&
  shift.startsAt !== null &&
  shift.endsAt !== null &&
  Date.parse(shift.startsAt) <= now.getTime() &&
  now.getTime() < Date.parse(shift.endsAt);

const checkOwnUpcomingShift = ({
  shift,
  requesterId,
  now,
}: {
  shift: ShiftRow;
  requesterId: string;
  now: Date;
}): RequestCheck => {
  if (shift.memberId !== requesterId) {
    return fail('You can only send a request about your own shift.');
  }

  return isUpcoming(shift, now)
    ? { ok: true }
    : fail('This shift has already started.');
};

export const validateLeaveRequest = ({
  shift,
  requesterId,
  coverMode,
  substituteMemberId,
  now,
}: {
  shift: ShiftRow;
  requesterId: string;
  coverMode: unknown;
  substituteMemberId: unknown;
  now: Date;
}): RequestCheck => {
  const isLate =
    shift.memberId === requesterId && isStartedWithoutCheckIn(shift, now);
  const ownShift = isLate
    ? { ok: true as const }
    : checkOwnUpcomingShift({ shift, requesterId, now });

  if (!ownShift.ok) {
    return ownShift;
  }

  if (shift.needsCover) {
    return fail('This shift already has an open leave request.');
  }

  if (isLate) {
    return { ok: true };
  }

  if (
    typeof coverMode !== 'string' ||
    !COVER_MODES.includes(coverMode) ||
    (coverMode === 'ARRANGED' && readRequestText(substituteMemberId) === null)
  ) {
    return fail('Choose who covers the shift.');
  }

  return { ok: true };
};

// The timesheet reads late-cancel history and leave flags by memberId, so a
// swap would hand them to the partner.
export const hasSwapBlockingHistory = (
  shift: Pick<
    ShiftRow,
    'needsCover' | 'isLateCancel' | 'previousStartTime' | 'previousEndTime'
  >,
): boolean =>
  shift.needsCover ||
  shift.isLateCancel ||
  shift.previousStartTime !== null ||
  shift.previousEndTime !== null;

export const validateSwapRequest = ({
  shift,
  otherShift,
  requesterId,
  now,
}: {
  shift: ShiftRow;
  otherShift: ShiftRow | null;
  requesterId: string;
  now: Date;
}): RequestCheck => {
  const ownShift = checkOwnUpcomingShift({ shift, requesterId, now });

  if (!ownShift.ok) {
    return ownShift;
  }

  if (
    otherShift === null ||
    otherShift.memberId === null ||
    otherShift.memberId === requesterId ||
    !isActiveAssignment(otherShift) ||
    !isUpcoming(otherShift, now)
  ) {
    return fail('Pick an upcoming shift held by another member.');
  }

  return hasSwapBlockingHistory(shift) || hasSwapBlockingHistory(otherShift)
    ? fail(
        'A shift that needs cover, was shortened or was cancelled late cannot be swapped.',
      )
    : { ok: true };
};

// The proposed pair must already be a valid attendance for the row, so the
// approval only has to write it.
export const validateAttendanceFixRequest = ({
  shift,
  requesterId,
  checkInAt,
  checkOutAt,
  now,
}: {
  shift: ShiftRow;
  requesterId: string;
  checkInAt: string | null | undefined;
  checkOutAt: string | null | undefined;
  now: Date;
}): RequestCheck => {
  if (shift.memberId !== requesterId) {
    return fail('You can only send a request about your own shift.');
  }

  if (shift.startsAt !== null && Date.parse(shift.startsAt) > now.getTime()) {
    return fail('This shift has not started yet.');
  }

  if (
    (checkInAt === undefined || checkInAt === null) &&
    (checkOutAt === undefined || checkOutAt === null)
  ) {
    return fail('Propose a check-in or a check-out time.');
  }

  const editable = checkAttendanceEditable(shift);

  if (!editable.ok) {
    return fail(editable.error);
  }

  const punches = validateAttendancePunches({
    checkInAt: checkInAt ?? shift.checkInAt,
    checkOutAt: checkOutAt ?? shift.checkOutAt,
    now,
  });

  return punches.ok ? { ok: true } : fail(punches.error);
};

// Spec 6.1: the leave form warns when the week falls under the minimum.
export const buildLeaveHoursWarning = ({
  shift,
  weekRows,
  minWeeklyHours,
}: {
  shift: ShiftRow;
  weekRows: ShiftRow[];
  minWeeklyHours: number;
}): RequestMessage | null => {
  const weekStart = getWeekStart(shift.date);
  const keptMinutes = weekRows
    .filter(
      (row) =>
        row.id !== shift.id &&
        row.memberId === shift.memberId &&
        row.source !== 'OT' &&
        isActiveAssignment(row) &&
        getWeekStart(row.date) === weekStart,
    )
    .reduce((total, row) => total + readRowMinutes(row), 0);

  return keptMinutes < minWeeklyHours * MINUTES_PER_HOUR
    ? {
        message: 'Your week drops to {hours}h, under the {minimum}h minimum.',
        values: {
          hours: Math.round((keptMinutes / MINUTES_PER_HOUR) * 100) / 100,
          minimum: minWeeklyHours,
        },
      }
    : null;
};
