import { TIMESHEET_CONFIRM_DEADLINE_DAY } from '../constants/timesheet-confirm-deadline-day';
import { type MonthlyTimesheetRow } from '../types/monthly-timesheet-row';
import { addMonthsToMonthValue } from './shift-calendar.util';
import { hasMonthEnded } from './timesheet-month.util';

export type TimesheetConfirmationAction = 'CONFIRM' | 'DISPUTE';

export type TimesheetConfirmationPatch = {
  confirmation: 'CONFIRMED' | 'DISPUTED';
  disputeNote: string | null;
  resolutionNote?: null;
  // Answering ends a reopen.
  reopenedAt: null;
};

export type TimesheetConfirmationOutcome =
  | { ok: true; patch: TimesheetConfirmationPatch }
  | { ok: false; error: string };

// The first instant the member can no longer answer: 00:00 ICT of the day after
// the deadline day, in the month that follows `month`.
export const getTimesheetConfirmClosesAt = (month: string): Date =>
  new Date(
    `${addMonthsToMonthValue(month, 1)}-${String(
      TIMESHEET_CONFIRM_DEADLINE_DAY + 1,
    ).padStart(2, '0')}T00:00:00+07:00`,
  );

export const isTimesheetConfirmationOpen = (
  month: string,
  now: Date,
): boolean => now.getTime() < getTimesheetConfirmClosesAt(month).getTime();

// `reopenedAt` is set by a manager's resolve that reopens the row, and by a
// recompute that moves the figures under a member who had answered; the member's
// next answer clears it.
export const isTimesheetReopened = (
  row: Pick<MonthlyTimesheetRow, 'reopenedAt'>,
): boolean => typeof row.reopenedAt === 'string';

// A month is answered once it has ended. The deadline only closes a row the
// member never answered; a reopened row gets a fresh window whatever the day.
export const isTimesheetConfirmable = ({
  month,
  row,
  now,
}: {
  month: string;
  row: Pick<MonthlyTimesheetRow, 'reopenedAt'>;
  now: Date;
}): boolean =>
  hasMonthEnded(month, now) &&
  (isTimesheetConfirmationOpen(month, now) || isTimesheetReopened(row));

export const readConfirmationAction = (
  value: unknown,
): TimesheetConfirmationAction | null =>
  value === 'CONFIRM' || value === 'DISPUTE' ? value : null;

// Spec 9 step 3 and edge 22: the member answers until the deadline; after it a
// row nobody answered stays as it is and only the manager's export remains.
export const planTimesheetConfirmation = ({
  month,
  row,
  action,
  note,
  now,
}: {
  month: string;
  row: Pick<MonthlyTimesheetRow, 'reopenedAt'>;
  action: TimesheetConfirmationAction;
  note: string | null;
  now: Date;
}): TimesheetConfirmationOutcome => {
  if (!hasMonthEnded(month, now)) {
    return { ok: false, error: 'This month has not ended yet.' };
  }

  if (!isTimesheetConfirmable({ month, row, now })) {
    return {
      ok: false,
      error: 'The confirmation period for this month has ended.',
    };
  }

  if (action === 'CONFIRM') {
    return {
      ok: true,
      patch: {
        confirmation: 'CONFIRMED',
        disputeNote: null,
        reopenedAt: null,
      },
    };
  }

  const disputeNote = note?.trim() ?? '';

  if (disputeNote === '') {
    return {
      ok: false,
      error: 'Explain what is wrong when you dispute the month.',
    };
  }

  // The old reply answered the old dispute.
  return {
    ok: true,
    patch: {
      confirmation: 'DISPUTED',
      disputeNote,
      resolutionNote: null,
      reopenedAt: null,
    },
  };
};
