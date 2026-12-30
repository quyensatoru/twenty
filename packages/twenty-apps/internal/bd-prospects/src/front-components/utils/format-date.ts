import { t } from 'twenty-sdk/front-component';

import {
  type CalendarDay,
  countDaysBetween,
  fromCalendarDay,
  toCalendarDay,
} from '../../utils/calendar-day';

const formatDate = (
  date: Date,
  locale: string,
  options: Intl.DateTimeFormatOptions,
) =>
  new Intl.DateTimeFormat(locale, {
    ...options,
    ...(date.getFullYear() === new Date().getFullYear()
      ? {}
      : { year: 'numeric' }),
  }).format(date);

export const formatDay = (day: CalendarDay, locale: string): string => {
  const daysAway = countDaysBetween(toCalendarDay(new Date()), day);

  if (daysAway === 0) {
    return t('Today');
  }

  if (daysAway === 1) {
    return t('Tomorrow');
  }

  if (daysAway === -1) {
    return t('Yesterday');
  }

  return formatDate(fromCalendarDay(day), locale, {
    day: 'numeric',
    month: 'short',
  });
};

export const formatInstantDay = (instant: string, locale: string): string =>
  formatDay(toCalendarDay(new Date(instant)), locale);

export const formatTime = (instant: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(instant));

export const formatInstant = (instant: string, locale: string): string =>
  `${formatInstantDay(instant, locale)}, ${formatTime(instant, locale)}`;

export const formatMonth = (day: CalendarDay, locale: string): string =>
  new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    fromCalendarDay(day),
  );

// Monday first.
export const getWeekdayLabels = (locale: string): string[] =>
  Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(
      new Date(2024, 0, 1 + index),
    ),
  );
