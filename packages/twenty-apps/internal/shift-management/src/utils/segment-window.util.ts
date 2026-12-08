import { readMinutesOfDay } from './read-minutes-of-day.util';
import {
  formatMinutesOfDay,
  getScheduledMinutes,
  MINUTES_PER_DAY,
  parseHHmm,
} from './shift-time.util';

// Minutes from 00:00 of the segment's `date`, so a window past midnight runs
// above 1440 and two windows of one segment compare as plain numbers.
export type MinuteWindow = { start: number; end: number };

export type TimeWindow = { startTime: string; endTime: string };

const MILLISECONDS_PER_MINUTE = 60_000;

export const readSegmentWindow = ({
  startTime,
  endTime,
}: TimeWindow): MinuteWindow => {
  const start = parseHHmm(startTime);

  return { start, end: start + getScheduledMinutes(startTime, endTime) };
};

// Reads HH:mm input against the segment it falls in: a time before the
// segment's start is on the next day. Null when either time is not HH:mm.
export const readWindowInSegment = (
  segment: MinuteWindow,
  window: { startTime: unknown; endTime: unknown },
): MinuteWindow | null => {
  const startMinutes = readMinutesOfDay(window.startTime, {
    allowEndOfDay: true,
  });
  const endMinutes = readMinutesOfDay(window.endTime, { allowEndOfDay: true });

  if (startMinutes === null || endMinutes === null) {
    return null;
  }

  const start =
    startMinutes < segment.start
      ? startMinutes + MINUTES_PER_DAY
      : startMinutes;
  const end = endMinutes + (start >= MINUTES_PER_DAY ? MINUTES_PER_DAY : 0);

  return { start, end: end <= start ? end + MINUTES_PER_DAY : end };
};

const formatStart = (minutes: number): string =>
  formatMinutesOfDay(minutes % MINUTES_PER_DAY);

// An end exactly at midnight reads 24:00, like the templates do.
const formatEnd = (minutes: number): string =>
  minutes === MINUTES_PER_DAY
    ? '24:00'
    : formatMinutesOfDay(minutes % MINUTES_PER_DAY);

export const formatWindow = (window: MinuteWindow): TimeWindow => ({
  startTime: formatStart(window.start),
  endTime: formatEnd(window.end),
});

export const getWindowMinutes = (window: MinuteWindow): number =>
  window.end - window.start;

export const doWindowsOverlap = (
  left: MinuteWindow,
  right: MinuteWindow,
): boolean => left.start < right.end && right.start < left.end;

export const isWindowInside = (
  inner: MinuteWindow,
  outer: MinuteWindow,
): boolean =>
  inner.start >= outer.start &&
  inner.end <= outer.end &&
  inner.end > inner.start;

// What is left of `base` once every `taken` window is cut out, in order.
export const subtractWindows = (
  base: MinuteWindow,
  taken: MinuteWindow[],
): MinuteWindow[] => {
  let pieces: MinuteWindow[] = [base];

  for (const cut of taken) {
    pieces = pieces.flatMap((piece) => {
      if (!doWindowsOverlap(piece, cut)) {
        return [piece];
      }

      return [
        { start: piece.start, end: Math.max(piece.start, cut.start) },
        { start: Math.min(piece.end, cut.end), end: piece.end },
      ].filter((rest) => rest.end > rest.start);
    });
  }

  return pieces;
};

// Absolute instants of a window, by its offset from the segment's own start
// instant (so a window after midnight lands on the next calendar day).
export const getWindowInstants = ({
  segment,
  segmentStartsAt,
  window,
}: {
  segment: MinuteWindow;
  segmentStartsAt: string;
  window: MinuteWindow;
}): { startsAt: string; endsAt: string } => {
  const segmentStartMillis = Date.parse(segmentStartsAt);

  return {
    startsAt: new Date(
      segmentStartMillis +
        (window.start - segment.start) * MILLISECONDS_PER_MINUTE,
    ).toISOString(),
    endsAt: new Date(
      segmentStartMillis +
        (window.end - segment.start) * MILLISECONDS_PER_MINUTE,
    ).toISOString(),
  };
};
