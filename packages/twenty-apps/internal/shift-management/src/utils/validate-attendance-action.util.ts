import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import {
  computeLateMinutes,
  computeWorkingMinutes,
} from './derive-attendance.util';
import { formatMinutesOfDay, getIctMinutesOfDay } from './shift-time.util';

const MILLISECONDS_PER_MINUTE = 60_000;

// `error` is an English template translated by the front through the locale
// catalog; `values` fill its {placeholders}.
export type AttendanceOutcome<TPatch> =
  | { ok: true; patch: TPatch }
  | {
      ok: false;
      error: string;
      values?: Record<string, string | number>;
    };

export type CheckInPatch = {
  checkInAt: string;
  status: 'IN_PROGRESS';
  checkInLateMinutes: number | null;
};

export type CheckOutPatch = {
  checkOutAt: string;
  status: 'COMPLETED';
  workingMinutes: number;
  crispNotesConfirmed: boolean;
  handoverNote?: string;
};

const NO_SCHEDULE_FAILURE = {
  ok: false,
  error:
    'This shift has no scheduled start and end time, so attendance cannot be recorded.',
} as const;

export type CheckInWindow = { opensAt: number; closesAt: number };

// Check-in is open from `opensAt` to `closesAt`, both inclusive (epoch ms).
// Shared with the My shift screen so its button never disagrees with this rule.
export const readCheckInWindow = (
  shift: { startsAt: string; endsAt: string },
  settings: Pick<ShiftSettings, 'checkInOpensBeforeMinutes'>,
): CheckInWindow => ({
  opensAt:
    Date.parse(shift.startsAt) -
    settings.checkInOpensBeforeMinutes * MILLISECONDS_PER_MINUTE,
  closesAt: Date.parse(shift.endsAt),
});

// Window and lateness are read from the row's startsAt/endsAt, so a shift past
// midnight opens the evening before.
export const validateCheckIn = ({
  shift,
  settings,
  now,
}: {
  shift: ShiftRow;
  settings: Pick<
    ShiftSettings,
    'checkInOpensBeforeMinutes' | 'lateAfterMinutes'
  >;
  now: Date;
}): AttendanceOutcome<CheckInPatch> => {
  const { startsAt, endsAt } = shift;

  if (startsAt === null || endsAt === null) {
    return NO_SCHEDULE_FAILURE;
  }

  // Before the status check: a started shift is IN_PROGRESS, and the second
  // punch must hear "already checked in", not "not open" (edge 10).
  if (shift.checkInAt !== null) {
    return { ok: false, error: 'Already checked in.' };
  }

  if (shift.status !== 'UPCOMING') {
    return { ok: false, error: 'Shift is not open for check-in.' };
  }

  const window = readCheckInWindow({ startsAt, endsAt }, settings);

  if (now.getTime() < window.opensAt) {
    return {
      ok: false,
      error: 'Too early to check in — opens {opensAt} ICT.',
      values: {
        opensAt: formatMinutesOfDay(
          getIctMinutesOfDay(new Date(window.opensAt)),
        ),
      },
    };
  }

  if (now.getTime() > window.closesAt) {
    return {
      ok: false,
      error: 'Too late to check in — the shift window has ended.',
    };
  }

  const checkInAt = now.toISOString();

  return {
    ok: true,
    patch: {
      checkInAt,
      status: 'IN_PROGRESS',
      checkInLateMinutes: computeLateMinutes({
        startsAt,
        checkInAt,
        lateAfterMinutes: settings.lateAfterMinutes,
      }),
    },
  };
};

export const validateCheckOut = ({
  shift,
  settings,
  now,
  crispNotesConfirmed,
  handoverNote,
  skipCrispNoteGate = false,
}: {
  shift: ShiftRow;
  settings: Pick<
    ShiftSettings,
    'earlyCheckOutToleranceMinutes' | 'requireCrispNoteOnCheckOut'
  >;
  now: Date;
  crispNotesConfirmed: boolean;
  handoverNote: string | null;
  // The `!shift` command has no box to tick, so it skips the gate and the row
  // keeps crispNotesConfirmed false instead of recording a confirmation nobody gave.
  skipCrispNoteGate?: boolean;
}): AttendanceOutcome<CheckOutPatch> => {
  const { startsAt, endsAt } = shift;

  if (startsAt === null || endsAt === null) {
    return NO_SCHEDULE_FAILURE;
  }

  if (shift.checkInAt === null) {
    return { ok: false, error: 'Not checked in yet.' };
  }

  if (shift.checkOutAt !== null) {
    return { ok: false, error: 'Already checked out.' };
  }

  // The tick closes a shift left open; the way back is an attendance fix, not a
  // late check-out that would skip the manager's review.
  if (shift.status === 'AUTO_CLOSED') {
    return {
      ok: false,
      error:
        'This shift was closed automatically. Send an attendance fix request instead.',
    };
  }

  if (shift.status !== 'IN_PROGRESS') {
    return { ok: false, error: 'This shift is not in progress.' };
  }

  if (
    settings.requireCrispNoteOnCheckOut &&
    !skipCrispNoteGate &&
    !crispNotesConfirmed
  ) {
    return {
      ok: false,
      error:
        'Confirm that you have noted your open Chatwoot conversations before checking out.',
    };
  }

  const checkOutAt = now.toISOString();
  const trimmedNote = handoverNote?.trim() ?? '';

  return {
    ok: true,
    patch: {
      checkOutAt,
      status: 'COMPLETED',
      workingMinutes: computeWorkingMinutes({
        startsAt,
        endsAt,
        checkOutAt,
        earlyCheckOutToleranceMinutes: settings.earlyCheckOutToleranceMinutes,
      }),
      crispNotesConfirmed,
      ...(trimmedNote.length > 0 ? { handoverNote: trimmedNote } : {}),
    },
  };
};
