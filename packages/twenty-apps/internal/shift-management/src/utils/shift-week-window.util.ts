import {
  addDaysToIsoDate,
  getIctWeekRange,
  getWeekdayIndex,
} from './shift-calendar.util';
import { getShiftStartUtcMillis } from './shift-time.util';

const DAYS_PER_WEEK = 7;

export const getWeekStart = (date: string): string =>
  addDaysToIsoDate(date, -getWeekdayIndex(date));

// Always next week, even late on Sunday.
export const getRegistrationWeek = (now: Date): string =>
  addDaysToIsoDate(getIctWeekRange(now).fromDate, DAYS_PER_WEEK);

export const getWeekStartInstant = (weekStart: string): Date =>
  new Date(getShiftStartUtcMillis(weekStart, '00:00'));

export const hasWeekStarted = (weekStart: string, now: Date): boolean =>
  now.getTime() >= getWeekStartInstant(weekStart).getTime();
