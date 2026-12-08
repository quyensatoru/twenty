import { MINUTES_PER_DAY, parseHHmm } from './shift-time.util';

// Null for anything that is not an HH:mm string. 24:00 is a valid end of a
// template but never a clock time a job can run at, so callers opt in.
export const readMinutesOfDay = (
  value: unknown,
  { allowEndOfDay }: { allowEndOfDay: boolean },
): number | null => {
  if (typeof value !== 'string') {
    return null;
  }

  try {
    const minutes = parseHHmm(value);

    return minutes === MINUTES_PER_DAY && !allowEndOfDay ? null : minutes;
  } catch {
    return null;
  }
};
