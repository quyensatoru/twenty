import { formatDayMonth } from './format-day-month.util';
import {
  formatMinutesOfDay,
  getIctMinutesOfDay,
  getTodayIct,
} from './shift-time.util';

// '2026-12-04T06:40:00Z' -> '13:40 04/12' in ICT
export const formatIctDateTime = (instant: Date): string =>
  `${formatMinutesOfDay(getIctMinutesOfDay(instant))} ${formatDayMonth(getTodayIct(instant))}`;
