import { addMonthsToMonthValue, getIctMonthValue } from './shift-calendar.util';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const isMonthValue = (value: unknown): value is string =>
  typeof value === 'string' && MONTH_PATTERN.test(value);

export type TimesheetMonthRequest =
  | { ok: true; month: string }
  | { ok: false; error: string };

// A missing month falls back to `fallbackMonth` when the route has a natural
// default; a present one must be well formed.
export const readTimesheetMonth = (
  value: unknown,
  fallbackMonth: string | null,
): TimesheetMonthRequest => {
  if (
    (value === undefined || value === null || value === '') &&
    fallbackMonth
  ) {
    return { ok: true, month: fallbackMonth };
  }

  return isMonthValue(value)
    ? { ok: true, month: value }
    : { ok: false, error: 'month must be in the form YYYY-MM.' };
};

// A shift belongs to the month of its ICT date, even one that ends after midnight.
export const getMonthOfIctDate = (date: string): string => date.slice(0, 7);

export const getPreviousIctMonth = (now: Date): string =>
  addMonthsToMonthValue(getIctMonthValue(now), -1);

// The ICT month as UTC instants: [start, end).
export const getMonthInstantRange = (
  month: string,
): { startsAt: string; endsAt: string } => ({
  startsAt: new Date(`${month}-01T00:00:00+07:00`).toISOString(),
  endsAt: new Date(
    `${addMonthsToMonthValue(month, 1)}-01T00:00:00+07:00`,
  ).toISOString(),
});

export const hasMonthEnded = (month: string, now: Date): boolean =>
  now.getTime() >= Date.parse(getMonthInstantRange(month).endsAt);
