import { t } from 'twenty-sdk/front-component';

import { formatDayMonth } from '../../../utils/format-day-month.util';
import { getWeekdayIndex } from '../../../utils/shift-calendar.util';
import { type WeekRegistrationSummary } from '../../../utils/summarize-week-registration.util';
import { formatHours } from './utils/registration-status.util';

export const readWeekdayLabel = (date: string): string => {
  switch (getWeekdayIndex(date)) {
    case 0:
      return t('Mon');
    case 1:
      return t('Tue');
    case 2:
      return t('Wed');
    case 3:
      return t('Thu');
    case 4:
      return t('Fri');
    case 5:
      return t('Sat');
    default:
      return t('Sun');
  }
};

// 'T7 12/12'
export const readDayHeading = (date: string): string =>
  `${readWeekdayLabel(date)} ${formatDayMonth(date)}`;

export type RuleTick = { key: string; isOk: boolean; text: string };

export const readRuleTicks = (
  rules: WeekRegistrationSummary['rules'],
): RuleTick[] => {
  const { minHours, weekdayShifts, weekendShifts } = rules;
  const minimumHours = formatHours(minHours.minimumMinutes);

  return [
    {
      key: 'min-hours',
      isOk: minHours.ok,
      text: minHours.ok
        ? t('At least {minimumHours}h this week', { minimumHours })
        : t('Missing {missingHours}h of the {minimumHours}h minimum.', {
            missingHours: formatHours(
              minHours.minimumMinutes - minHours.actualMinutes,
            ),
            minimumHours,
          }),
    },
    {
      key: 'weekday-shifts',
      isOk: weekdayShifts.ok,
      text: weekdayShifts.ok
        ? t('Mon – Fri shifts: {minimum} or more', {
            minimum: weekdayShifts.minimum,
          })
        : t('Only {actual}/{minimum} shifts Mon – Fri', {
            actual: weekdayShifts.actual,
            minimum: weekdayShifts.minimum,
          }),
    },
    {
      key: 'weekend-shifts',
      isOk: weekendShifts.ok,
      text: weekendShifts.ok
        ? t('Weekend shifts: {actual} (within {minimum} – {maximum})', {
            actual: weekendShifts.actual,
            minimum: weekendShifts.minimum,
            maximum: weekendShifts.maximum,
          })
        : t('Pick {minimum} – {maximum} weekend shifts, you have {actual}', {
            actual: weekendShifts.actual,
            minimum: weekendShifts.minimum,
            maximum: weekendShifts.maximum,
          }),
    },
  ];
};

export const readCarriedSourceLabel = (source: string | null): string => {
  switch (source) {
    case 'TAKEOVER':
      return t('Taking over');
    case 'OT':
      return 'OT';
    case 'MANAGER':
      return t('Assigned by a manager');
    default:
      return t('Other shift');
  }
};
