import {
  addDaysToIsoDate,
  getIctWeekRange,
  getWeekdayIndex,
} from './shift-calendar.util';
import { getShiftStartUtcMillis } from './shift-time.util';

const DAYS_PER_WEEK = 7;

export const getWeekStart = (date: string): string =>
  addDaysToIsoDate(date, -getWeekdayIndex(date));

// Always next week, even on the Sunday after the deadline has passed.
export const getRegistrationWeek = (now: Date): string =>
  addDaysToIsoDate(getIctWeekRange(now).fromDate, DAYS_PER_WEEK);

export const getRegistrationDeadline = (
  weekStart: string,
  deadlineTime: string,
): Date =>
  new Date(
    getShiftStartUtcMillis(addDaysToIsoDate(weekStart, -1), deadlineTime),
  );
