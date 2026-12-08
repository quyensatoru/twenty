import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import { type ShiftSettings } from '../types/shift-settings';
import { getWeekdayIndex } from './shift-calendar.util';

type SummarySettings = Pick<
  ShiftSettings,
  | 'minWeeklyHours'
  | 'minWeekdayShifts'
  | 'weekendShiftsMin'
  | 'weekendShiftsMax'
>;

export type WeekRegistrationSummary = {
  rules: {
    minHours: { ok: boolean; actualMinutes: number; minimumMinutes: number };
    weekdayShifts: { ok: boolean; actual: number; minimum: number };
    weekendShifts: {
      ok: boolean;
      actual: number;
      minimum: number;
      maximum: number;
    };
  };
  totalMinutes: number;
  missingMinutes: number;
};

const MINUTES_PER_HOUR = 60;

// The three registration rules over the shifts a member would hold; the caller
// leaves out whatever must not count (OT, cancelled rows).
export const summarizeWeekRegistration = ({
  shifts,
  settings,
}: {
  shifts: { date: string; minutes: number }[];
  settings: SummarySettings;
}): WeekRegistrationSummary => {
  const totalMinutes = shifts.reduce((sum, shift) => sum + shift.minutes, 0);
  const weekendShiftCount = shifts.filter((shift) =>
    WEEK_DAY_INDEXES_BY_DAY_KIND.WEEKEND.includes(getWeekdayIndex(shift.date)),
  ).length;
  const weekdayShiftCount = shifts.length - weekendShiftCount;
  const minimumMinutes = settings.minWeeklyHours * MINUTES_PER_HOUR;

  return {
    rules: {
      minHours: {
        ok: totalMinutes >= minimumMinutes,
        actualMinutes: totalMinutes,
        minimumMinutes,
      },
      weekdayShifts: {
        ok: weekdayShiftCount >= settings.minWeekdayShifts,
        actual: weekdayShiftCount,
        minimum: settings.minWeekdayShifts,
      },
      weekendShifts: {
        ok:
          weekendShiftCount >= settings.weekendShiftsMin &&
          weekendShiftCount <= settings.weekendShiftsMax,
        actual: weekendShiftCount,
        minimum: settings.weekendShiftsMin,
        maximum: settings.weekendShiftsMax,
      },
    },
    totalMinutes,
    missingMinutes: Math.max(0, minimumMinutes - totalMinutes),
  };
};
