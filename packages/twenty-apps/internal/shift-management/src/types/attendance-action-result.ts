import { type ShiftRow } from './shift-row';

// Doubles as the route response: a business rejection is `success: false` with
// an English message (and the values of its {placeholders}) for the front to translate.
export type AttendanceActionResult =
  | { success: true; shift: ShiftRow }
  | {
      success: false;
      error: string;
      values?: Record<string, string | number>;
    };
