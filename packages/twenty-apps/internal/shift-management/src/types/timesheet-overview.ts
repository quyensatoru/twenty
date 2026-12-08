import { type TimesheetRowView } from '../utils/timesheet-rows.util';
import { type TimesheetShiftRow } from './timesheet-shift-row';
import { type TimesheetValues } from './timesheet-values';

export type TimesheetRowEntry = TimesheetRowView & {
  isOwnRow: boolean;
  // Per row: a row a manager reopened stays answerable after the deadline.
  isConfirmationOpen: boolean;
  isReopened: boolean;
  // The month has not ended, so no one can answer yet.
  isBeforeConfirmation: boolean;
};

export type TimesheetDetailShift = TimesheetShiftRow & { lostMinutes: number };

// GET /cs-shift/timesheet
export type TimesheetOverview = {
  month: string;
  isLocked: boolean;
  lockedAt: string | null;
  computedAt: string | null;
  hasMonthEnded: boolean;
  // The month's deadline only; rows carry their own flag.
  isConfirmationOpen: boolean;
  confirmClosesAt: string;
  memberCount: number;
  confirmationCounts: { pending: number; confirmed: number; disputed: number };
  totals: TimesheetValues;
  rows: TimesheetRowEntry[];
  detail?: { memberId: string; shifts: TimesheetDetailShift[] };
};
