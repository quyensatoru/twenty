import { addDaysToIsoDate } from './shift-calendar.util';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// The round trip through the calendar rejects 2026-02-31, which the pattern accepts.
export const isRealIsoDate = (value: unknown): value is string =>
  typeof value === 'string' &&
  ISO_DATE_PATTERN.test(value) &&
  addDaysToIsoDate(value, 0) === value;
