import {
  type MyShiftCard,
  type MyShiftHistoryItem,
  type MyShiftUpcomingItem,
} from '../../../../types/my-shift-overview';
import { type MyShiftClock } from '../../../../utils/my-shift-state.util';
import {
  formatMinutesOfDay,
  getIctMinutesOfDay,
} from '../../../../utils/shift-time.util';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86_400;
const SECOND_TICK_MS = 1000;
const MINUTE_TICK_MS = 15_000;

const pad = (value: number): string => String(value).padStart(2, '0');

// '08:00' under an hour (minutes:seconds, as the design), '5:08:00' under a day.
export const formatCountdown = (seconds: number): string => {
  const hours = Math.floor(seconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((seconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(rest)}`
    : `${pad(minutes)}:${pad(rest)}`;
};

// '0:01' on duty.
export const formatHoursMinutes = (minutes: number): string =>
  `${Math.floor(minutes / 60)}:${pad(minutes % 60)}`;

// Seconds only matter while the countdown shows them; a day or more out, or a
// shift being worked, moves in minutes. Null: nothing on screen runs.
export const readTickIntervalMs = (
  clock: MyShiftClock | null,
): number | null => {
  if (
    clock === null ||
    clock.phase === null ||
    clock.phase === 'DONE' ||
    clock.phase === 'AUTO_CLOSED'
  ) {
    return null;
  }

  return clock.phase === 'BEFORE' && clock.secondsToStart < SECONDS_PER_DAY
    ? SECOND_TICK_MS
    : MINUTE_TICK_MS;
};

export const formatIctClock = (instant: string): string =>
  formatMinutesOfDay(getIctMinutesOfDay(new Date(instant)));

const COMPACT_TIME_PATTERN = /^(\d{1,2}):(\d{2})$/;

// Whole hours lose ':00' and every hour its leading zero: '4:53–5:30'.
const compactTime = (time: string | null): string => {
  if (time === null) {
    return '?';
  }

  const parts = COMPACT_TIME_PATTERN.exec(time);

  if (parts === null) {
    return time;
  }

  const [, hours, minutes] = parts;

  return minutes === '00' ? `${Number(hours)}` : `${Number(hours)}:${minutes}`;
};

// '14–19', '12:30–16', '4:53–5:30'
export const formatCompactWindow = (
  startTime: string | null,
  endTime: string | null,
): string => `${compactTime(startTime)}–${compactTime(endTime)}`;

export const readMidTime = (card: Pick<MyShiftCard, 'startsAt' | 'endsAt'>) =>
  formatIctClock(
    new Date(
      (Date.parse(card.startsAt) + Date.parse(card.endsAt)) / 2,
    ).toISOString(),
  );

const CHECK_OUT_PHASES = ['IN_PROGRESS', 'CHECK_OUT_DUE'];

// The shift a check-out form may be open for: the card's, while it runs.
export const readCheckOutShiftId = (
  card: Pick<MyShiftCard, 'shiftId' | 'phase'> | null,
): string | null =>
  card !== null && CHECK_OUT_PHASES.includes(card.phase) ? card.shiftId : null;

// "Xin nghỉ / nhờ người thay" is about the shift still ahead.
export const pickLeaveShiftId = (
  card: MyShiftCard | null,
  phase: MyShiftClock['phase'],
  upcoming: MyShiftUpcomingItem[],
): string | null =>
  card !== null && (phase === 'BEFORE' || phase === 'LATE')
    ? card.shiftId
    : (upcoming[0]?.id ?? null);

// "Gửi chấm công bù" is about the last shift with a missing punch.
export const pickAttendanceFixShiftId = (
  history: MyShiftHistoryItem[],
): string | null =>
  history.find(
    (item) => item.kind === 'FORGOT_CHECK_OUT' || item.kind === 'ABSENT',
  )?.id ?? null;

const MYSHOPIFY_SUFFIX = '.myshopify.com';

// 'greenline-bikes.myshopify.com' -> 'greenline-bikes'
export const readStoreLabel = (
  shopDomain: string | null,
  appName: string | null,
): string =>
  shopDomain === null || shopDomain === ''
    ? (appName ?? '?')
    : shopDomain.endsWith(MYSHOPIFY_SUFFIX)
      ? shopDomain.slice(0, -MYSHOPIFY_SUFFIX.length)
      : shopDomain;
