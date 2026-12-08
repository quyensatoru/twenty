import {
  formatMinutesOfDay,
  MINUTES_PER_DAY,
  parseHHmm,
} from './shift-time.util';

// A segment that ends exactly at midnight reads 24:00, like the templates do.
export const addHoursToTime = (startTime: string, hours: number): string => {
  const endMinutes = parseHHmm(startTime) + hours * 60;

  return formatMinutesOfDay(
    endMinutes > MINUTES_PER_DAY ? endMinutes - MINUTES_PER_DAY : endMinutes,
  );
};
