import { type CrispCellTone } from '../../../../types/crisp-overview';
import { addDaysToIsoDate } from '../../../../utils/shift-calendar.util';
import {
  getShiftEndUtcMillis,
  getShiftStartUtcMillis,
} from '../../../../utils/shift-time.util';

// The Thursday decides which month a week belongs to, as ISO weeks do.
const THURSDAY_OFFSET = 3;

export type CrispLevelBar = {
  okPercent: number;
  slowPercent: number;
  verySlowPercent: number;
};

const shareOf = (part: number, whole: number): number =>
  whole <= 0 ? 0 : Math.round((part / whole) * 1000) / 10;

// Widths of the three-colour bar; waits still pending leave the rest grey.
export const readLevelBar = ({
  waitCount,
  okCount,
  slowCount,
  verySlowCount,
}: {
  waitCount: number;
  okCount: number;
  slowCount: number;
  verySlowCount: number;
}): CrispLevelBar => ({
  okPercent: shareOf(okCount, waitCount),
  slowPercent: shareOf(slowCount, waitCount),
  verySlowPercent: shareOf(verySlowCount, waitCount),
});

export type CrispCellLook =
  | 'OK'
  | 'SLOW'
  | 'VERY_SLOW'
  | 'LIVE'
  | 'NO_SHIFT'
  | 'OUTSIDE';

// The route decides the tone (spec 7.2); a very slow wait outranks the shift
// being on duty now.
export const readCrispCellLook = ({
  tone,
  hasShift,
  isLive,
}: {
  tone: CrispCellTone;
  hasShift: boolean;
  isLive: boolean;
}): CrispCellLook => {
  if (!hasShift) {
    return 'NO_SHIFT';
  }

  if (tone === 'RED') {
    return 'VERY_SLOW';
  }

  if (tone === 'ORANGE') {
    return 'SLOW';
  }

  return isLive ? 'LIVE' : 'OK';
};

// A window past midnight belongs to the day it starts on.
export const isLiveWindow = ({
  date,
  startTime,
  endTime,
  now,
}: {
  date: string;
  startTime: string | null;
  endTime: string | null;
  now: number;
}): boolean => {
  if (startTime === null || endTime === null) {
    return false;
  }

  try {
    return (
      getShiftStartUtcMillis(date, startTime) <= now &&
      now < getShiftEndUtcMillis(date, startTime, endTime)
    );
  } catch {
    return false;
  }
};

export const readWeekMonth = (weekStart: string): string =>
  addDaysToIsoDate(weekStart, THURSDAY_OFFSET).slice(0, 7);

// Median minutes may be a half: '1.5' reads as 1'30".
export const formatMinutesAndSeconds = (minutes: number): string => {
  const wholeMinutes = Math.floor(minutes);
  const seconds = Math.round((minutes - wholeMinutes) * 60);

  return seconds === 0
    ? `${wholeMinutes}'`
    : `${wholeMinutes}'${String(seconds).padStart(2, '0')}"`;
};
