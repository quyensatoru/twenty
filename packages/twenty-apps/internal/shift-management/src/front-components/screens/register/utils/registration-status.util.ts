import { type RegistrationOverview } from '../../../../types/registration-overview';
import { formatDayMonth } from '../../../../utils/format-day-month.util';
import { addDaysToIsoDate } from '../../../../utils/shift-calendar.util';
import { getTodayIct } from '../../../../utils/shift-time.util';

const MINUTES_PER_HOUR = 60;
const DAYS_PER_WEEK = 7;
const THURSDAY_OFFSET = 3;
const MILLISECONDS_PER_DAY = 86_400_000;

// ISO 8601: a week belongs to the year of its Thursday.
export const getIsoWeekNumber = (weekStart: string): number => {
  const thursday = addDaysToIsoDate(weekStart, THURSDAY_OFFSET);
  const yearStart = Date.UTC(Number(thursday.slice(0, 4)), 0, 1);
  const dayOfYear = Math.round(
    (Date.parse(`${thursday}T00:00:00Z`) - yearStart) / MILLISECONDS_PER_DAY,
  );

  return Math.floor(dayOfYear / DAYS_PER_WEEK) + 1;
};

export type RegistrationStatus = {
  weekNumber: number;
  firstDate: string;
  lastDate: string;
  year: string;
  // Null until the first submission ("Chưa nộp").
  submittedDate: string | null;
  isFirstSubmission: boolean;
};

export const readRegistrationStatus = (
  overview: Pick<
    RegistrationOverview,
    'weekStart' | 'submittedAt' | 'firstSubmittedAt'
  >,
): RegistrationStatus => {
  const lastDay = addDaysToIsoDate(overview.weekStart, DAYS_PER_WEEK - 1);

  return {
    weekNumber: getIsoWeekNumber(overview.weekStart),
    firstDate: formatDayMonth(overview.weekStart),
    lastDate: formatDayMonth(lastDay),
    year: lastDay.slice(0, 4),
    submittedDate:
      overview.submittedAt === null
        ? null
        : formatDayMonth(getTodayIct(new Date(overview.submittedAt))),
    isFirstSubmission: overview.firstSubmittedAt === null,
  };
};

// Hours with at most two decimals, as the validator rounds them.
export const formatHours = (minutes: number): string =>
  String(Math.round((minutes / MINUTES_PER_HOUR) * 100) / 100);
