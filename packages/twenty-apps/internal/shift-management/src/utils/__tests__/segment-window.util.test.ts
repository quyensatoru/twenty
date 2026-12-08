import { describe, expect, it } from 'vitest';

import {
  formatWindow,
  getWindowInstants,
  readSegmentWindow,
  readWindowInSegment,
  subtractWindows,
} from '../segment-window.util';

describe('segment windows', () => {
  const evening = readSegmentWindow({ startTime: '19:00', endTime: '24:00' });
  const lateNight = readSegmentWindow({ startTime: '22:00', endTime: '02:00' });

  it('reads a segment ending at midnight up to 1440', () => {
    expect(evening).toEqual({ start: 1140, end: 1440 });
  });

  it('reads times after midnight on the next day of the segment', () => {
    expect(
      readWindowInSegment(lateNight, { startTime: '00:00', endTime: '02:00' }),
    ).toEqual({ start: 1440, end: 1560 });
    expect(
      readWindowInSegment(lateNight, { startTime: '23:00', endTime: '01:00' }),
    ).toEqual({ start: 1380, end: 1500 });
  });

  it('returns null for anything that is not HH:mm', () => {
    expect(
      readWindowInSegment(evening, { startTime: 19, endTime: '22:00' }),
    ).toBeNull();
  });

  it('formats an end at midnight as 24:00 and later ends on the clock', () => {
    expect(formatWindow({ start: 1320, end: 1440 })).toEqual({
      startTime: '22:00',
      endTime: '24:00',
    });
    expect(formatWindow({ start: 1440, end: 1560 })).toEqual({
      startTime: '00:00',
      endTime: '02:00',
    });
  });

  it('cuts taken windows out of a segment', () => {
    expect(
      subtractWindows(evening, [
        { start: 1200, end: 1320 },
        { start: 1380, end: 1500 },
      ]),
    ).toEqual([
      { start: 1140, end: 1200 },
      { start: 1320, end: 1380 },
    ]);
  });

  it('places a window by its offset from the segment start instant', () => {
    expect(
      getWindowInstants({
        segment: lateNight,
        segmentStartsAt: '2026-12-10T15:00:00.000Z',
        window: { start: 1440, end: 1560 },
      }),
    ).toEqual({
      startsAt: '2026-12-10T17:00:00.000Z',
      endsAt: '2026-12-10T19:00:00.000Z',
    });
  });
});
