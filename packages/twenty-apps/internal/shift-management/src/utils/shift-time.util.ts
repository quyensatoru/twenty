// Shift time math. The fork kept two copies of this (server shift-time.util.ts
// and front shiftWeek.ts); the app has one, shared by the logic functions and
// the front components, because both run out of the same package.

const ICT_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const HH_MM_PATTERN = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
// ICT is a fixed +07:00 offset (no DST since 1975), so an ICT wall-clock time
// maps to a UTC instant by subtracting exactly 7 hours.
const ICT_UTC_OFFSET_MINUTES = 420;
const MILLISECONDS_PER_MINUTE = 60_000;
export const MINUTES_PER_DAY = 1440;
export const MILLISECONDS_PER_DAY = 86_400_000;

// 'en-CA' returns YYYY-MM-DD directly; never build ICT dates with
// new Date(year, month, day).
const ICT_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: ICT_TIME_ZONE,
});

const ICT_TIME_OF_DAY_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: ICT_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const parseHHmm = (value: string): number => {
  if (!HH_MM_PATTERN.test(value)) {
    throw new Error(`Invalid HH:mm time: ${value}`);
  }
  const [hours, minutes] = value.split(':').map(Number);

  return hours * 60 + minutes;
};

export const getTodayIct = (now: Date = new Date()): string =>
  ICT_DATE_FORMATTER.format(now);

export const getIctMinutesOfDay = (at: Date): number => {
  const parts = ICT_TIME_OF_DAY_FORMATTER.formatToParts(at);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);

  return hour * 60 + minute;
};

export const formatMinutesOfDay = (minutesOfDay: number): string => {
  const hours = Math.floor(minutesOfDay / 60);
  const minutes = minutesOfDay % 60;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

// Scheduled window length in minutes; an overnight shift (end <= start) wraps
// past midnight.
export const getScheduledMinutes = (
  startTime: string | null,
  endTime: string | null,
): number => {
  if (startTime === null || endTime === null) {
    return 0;
  }

  const startMinutes = parseHHmm(startTime);
  let endMinutes = parseHHmm(endTime);

  if (endMinutes <= startMinutes) {
    endMinutes += MINUTES_PER_DAY;
  }

  return endMinutes - startMinutes;
};

// The UTC instant a shift's scheduled window starts, from its ICT calendar date
// + snapshot start. Used to gate registration: once the start has passed the
// shift is already underway and can no longer be registered.
export const getShiftStartUtcMillis = (
  date: string,
  startTime: string,
): number => {
  const [year, month, day] = date.split('-').map(Number);

  return (
    Date.UTC(year, month - 1, day) +
    (parseHHmm(startTime) - ICT_UTC_OFFSET_MINUTES) * MILLISECONDS_PER_MINUTE
  );
};

// The UTC instant a shift's scheduled window ends. Overnight windows
// (end <= start) wrap past midnight.
export const getShiftEndUtcMillis = (
  date: string,
  startTime: string,
  endTime: string,
): number =>
  getShiftStartUtcMillis(date, startTime) +
  getScheduledMinutes(startTime, endTime) * MILLISECONDS_PER_MINUTE;

// Completed working time as 'X.XXh' (e.g. 465 min -> '7.75h').
export const formatWorkingHours = (workingMinutes: number): string =>
  `${(workingMinutes / 60).toFixed(2)}h`;
