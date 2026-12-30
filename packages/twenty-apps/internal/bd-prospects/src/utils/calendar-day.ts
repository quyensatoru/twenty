// A calendar day as YYYY-MM-DD in the reader's own time zone, the format of
// Twenty's DATE fields.
export type CalendarDay = string;

const pad = (value: number) => String(value).padStart(2, '0');

export const toCalendarDay = (date: Date): CalendarDay =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// `new Date('2026-12-30')` is midnight UTC, which is the day before in the
// Americas; the parts are read as local time instead.
export const fromCalendarDay = (day: CalendarDay): Date => {
  const [year, month, date] = day.slice(0, 10).split('-').map(Number);

  return new Date(year, month - 1, date);
};

export const addDays = (day: CalendarDay, count: number): CalendarDay => {
  const date = fromCalendarDay(day);

  date.setDate(date.getDate() + count);

  return toCalendarDay(date);
};

export const addMonths = (day: CalendarDay, count: number): CalendarDay => {
  const date = fromCalendarDay(day);

  return toCalendarDay(
    new Date(date.getFullYear(), date.getMonth() + count, 1),
  );
};

export const countDaysBetween = (from: CalendarDay, to: CalendarDay): number =>
  Math.round(
    (fromCalendarDay(to).getTime() - fromCalendarDay(from).getTime()) /
      (24 * 60 * 60 * 1000),
  );

// Next Monday when today is Monday, never today.
export const getNextMonday = (today: CalendarDay): CalendarDay =>
  addDays(today, (8 - fromCalendarDay(today).getDay()) % 7 || 7);

// Six weeks from the Monday on or before the first of the month.
export const getMonthGrid = (day: CalendarDay): CalendarDay[] => {
  const date = fromCalendarDay(day);
  const first = toCalendarDay(new Date(date.getFullYear(), date.getMonth(), 1));
  const daysSinceMonday = (fromCalendarDay(first).getDay() + 6) % 7;
  const start = addDays(first, -daysSinceMonday);

  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
};
