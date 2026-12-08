import {
  getShiftEndUtcMillis,
  getShiftStartUtcMillis,
} from './shift-time.util';

const MILLISECONDS_PER_MINUTE = 60_000;

// Downstream checks (late minutes, auto-close, Crisp attribution) compare
// against these instants, never against `date` plus the text times.
export const computeShiftInstants = ({
  date,
  startTime,
  endTime,
}: {
  date: string;
  startTime: string;
  endTime: string;
}): { startsAt: string; endsAt: string } => ({
  startsAt: new Date(getShiftStartUtcMillis(date, startTime)).toISOString(),
  endsAt: new Date(
    getShiftEndUtcMillis(date, startTime, endTime),
  ).toISOString(),
});

const parseTimestampMillis = (timestamp: string): number => {
  const millis = Date.parse(timestamp);

  if (Number.isNaN(millis)) {
    throw new Error(`Invalid timestamp: ${timestamp}`);
  }

  return millis;
};

// Truncates toward zero so a partial minute never counts.
export const minutesBetween = (from: string, to: string): number => {
  const wholeMinutes = Math.trunc(
    (parseTimestampMillis(to) - parseTimestampMillis(from)) /
      MILLISECONDS_PER_MINUTE,
  );

  // Math.trunc returns -0 for a sub-minute negative gap; Object.is(-0, 0) is false.
  return wholeMinutes === 0 ? 0 : wholeMinutes;
};
