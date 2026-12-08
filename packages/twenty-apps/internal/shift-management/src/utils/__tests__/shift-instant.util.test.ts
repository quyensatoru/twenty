import { describe, expect, it } from 'vitest';

import { computeShiftInstants, minutesBetween } from '../shift-instant.util';

describe('computeShiftInstants', () => {
  it('maps an evening shift ending at 24:00 onto the same ICT date', () => {
    expect(
      computeShiftInstants({
        date: '2026-12-05',
        startTime: '20:00',
        endTime: '24:00',
      }),
    ).toEqual({
      startsAt: '2026-12-05T13:00:00.000Z',
      endsAt: '2026-12-05T17:00:00.000Z',
    });
  });

  it('puts a 00:00 start on the previous UTC day', () => {
    expect(
      computeShiftInstants({
        date: '2026-12-08',
        startTime: '00:00',
        endTime: '05:00',
      }).startsAt,
    ).toBe('2026-12-07T17:00:00.000Z');
  });

  it('ends the after-midnight shift at 05:00 ICT of the same date', () => {
    expect(
      computeShiftInstants({
        date: '2026-12-08',
        startTime: '00:00',
        endTime: '05:00',
      }).endsAt,
    ).toBe('2026-12-07T22:00:00.000Z');
  });

  it('rolls an end before the start to the next ICT day', () => {
    expect(
      computeShiftInstants({
        date: '2026-12-05',
        startTime: '22:00',
        endTime: '02:00',
      }),
    ).toEqual({
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T19:00:00.000Z',
    });
  });

  it('rolls over a month and year boundary, crossing a UTC date', () => {
    expect(
      computeShiftInstants({
        date: '2026-12-31',
        startTime: '20:00',
        endTime: '08:00',
      }),
    ).toEqual({
      startsAt: '2026-12-31T13:00:00.000Z',
      endsAt: '2027-01-01T01:00:00.000Z',
    });
  });

  it('treats equal start and end as a 24 hour shift', () => {
    expect(
      computeShiftInstants({
        date: '2026-12-05',
        startTime: '08:00',
        endTime: '08:00',
      }),
    ).toEqual({
      startsAt: '2026-12-05T01:00:00.000Z',
      endsAt: '2026-12-06T01:00:00.000Z',
    });
  });

  it('keeps a full-day shift ending at 24:00 as 24 hours long', () => {
    const { startsAt, endsAt } = computeShiftInstants({
      date: '2026-12-31',
      startTime: '00:00',
      endTime: '24:00',
    });

    expect(startsAt).toBe('2026-12-30T17:00:00.000Z');
    expect(endsAt).toBe('2026-12-31T17:00:00.000Z');
  });

  it('puts a morning shift start on the previous UTC day', () => {
    expect(
      computeShiftInstants({
        date: '2026-12-05',
        startTime: '06:00',
        endTime: '12:00',
      }),
    ).toEqual({
      startsAt: '2026-12-04T23:00:00.000Z',
      endsAt: '2026-12-05T05:00:00.000Z',
    });
  });

  it('rejects a malformed time', () => {
    expect(() =>
      computeShiftInstants({
        date: '2026-12-05',
        startTime: '8am',
        endTime: '12:00',
      }),
    ).toThrow('Invalid HH:mm time: 8am');
  });
});

describe('minutesBetween', () => {
  it('returns the whole minutes from the first instant to the second', () => {
    expect(
      minutesBetween('2026-12-05T13:00:00.000Z', '2026-12-05T13:45:00.000Z'),
    ).toBe(45);
  });

  it('returns a negative count when the second instant is earlier', () => {
    expect(
      minutesBetween('2026-12-05T13:45:00.000Z', '2026-12-05T13:00:00.000Z'),
    ).toBe(-45);
  });

  it('returns zero for identical instants', () => {
    expect(
      minutesBetween('2026-12-05T13:00:00.000Z', '2026-12-05T13:00:00.000Z'),
    ).toBe(0);
  });

  it('drops the partial minute toward zero in both directions', () => {
    expect(
      minutesBetween('2026-12-05T13:00:00.000Z', '2026-12-05T13:01:59.000Z'),
    ).toBe(1);
    expect(
      minutesBetween('2026-12-05T13:01:59.000Z', '2026-12-05T13:00:00.000Z'),
    ).toBe(-1);
  });

  it('returns a plain zero, not negative zero, for a sub-minute earlier gap', () => {
    expect(
      minutesBetween('2026-12-05T13:00:30.000Z', '2026-12-05T13:00:00.000Z'),
    ).toBe(0);
  });

  it('spans midnight and day boundaries', () => {
    expect(
      minutesBetween('2026-12-05T17:00:00.000Z', '2026-12-07T17:00:00.000Z'),
    ).toBe(2880);
  });

  it('rejects an unparseable timestamp', () => {
    expect(() =>
      minutesBetween('not-a-date', '2026-12-05T13:00:00.000Z'),
    ).toThrow('Invalid timestamp: not-a-date');
  });
});
