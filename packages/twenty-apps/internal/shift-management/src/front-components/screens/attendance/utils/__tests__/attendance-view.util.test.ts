import { describe, expect, it } from 'vitest';

import {
  formatPunchTime,
  readAttendanceDrawerActions,
  readAttendanceWorkingState,
  readAutoCloseDelayMinutes,
  resolvePunchInstant,
  shiftWeekStart,
} from '../attendance-view.util';

// Tue 01/12 19:00–24:00 ICT and Wed 02/12 00:00–05:00 ICT.
const EVENING = {
  startsAt: '2026-12-01T12:00:00.000Z',
  endsAt: '2026-12-01T17:00:00.000Z',
};
const NIGHT = {
  startsAt: '2026-12-01T17:00:00.000Z',
  endsAt: '2026-12-01T22:00:00.000Z',
};

describe('resolvePunchInstant', () => {
  it('reads a time inside the shift on the shift day', () => {
    expect(resolvePunchInstant({ ...EVENING, time: '19:02' })).toBe(
      '2026-12-01T12:02:00.000Z',
    );
  });

  it('reads 24:00 as the midnight that ends the shift', () => {
    expect(resolvePunchInstant({ ...EVENING, time: '24:00' })).toBe(
      EVENING.endsAt,
    );
  });

  it('puts a time just after midnight on the next day', () => {
    expect(resolvePunchInstant({ ...EVENING, time: '00:40' })).toBe(
      '2026-12-01T17:40:00.000Z',
    );
  });

  it('puts a check-in just before a night shift on the evening before', () => {
    expect(resolvePunchInstant({ ...NIGHT, time: '23:58' })).toBe(
      '2026-12-01T16:58:00.000Z',
    );
  });

  it('refuses text that is not a time', () => {
    expect(resolvePunchInstant({ ...EVENING, time: '7pm' })).toBeNull();
    expect(resolvePunchInstant({ ...EVENING, time: '' })).toBeNull();
  });
});

describe('formatPunchTime', () => {
  it('writes the midnight ending the shift day as 24:00', () => {
    expect(formatPunchTime(EVENING.endsAt, '2026-12-01')).toBe('24:00');
    expect(formatPunchTime(EVENING.startsAt, '2026-12-01')).toBe('19:00');
    expect(formatPunchTime(NIGHT.startsAt, '2026-12-02')).toBe('00:00');
  });
});

describe('shiftWeekStart', () => {
  it('moves by whole weeks', () => {
    expect(shiftWeekStart('2026-11-30', 1)).toBe('2026-12-07');
    expect(shiftWeekStart('2026-11-30', -1)).toBe('2026-11-23');
  });
});

describe('readAttendanceWorkingState', () => {
  it('counts a shift being worked, then waits on a pending fix', () => {
    expect(
      readAttendanceWorkingState(
        { status: 'IN_PROGRESS', workingMinutes: null },
        false,
      ),
    ).toEqual({ kind: 'COUNTING' });
    expect(
      readAttendanceWorkingState(
        { status: 'AUTO_CLOSED', workingMinutes: 0 },
        true,
      ),
    ).toEqual({ kind: 'AWAITING_FIX' });
    expect(
      readAttendanceWorkingState(
        { status: 'COMPLETED', workingMinutes: 300 },
        false,
      ),
    ).toEqual({ kind: 'MINUTES', minutes: 300 });
  });
});

describe('readAttendanceDrawerActions', () => {
  const autoClosed = {
    status: 'AUTO_CLOSED',
    endsAt: EVENING.endsAt,
    isEditable: true,
  };

  it('approves a pending fix through its request, with edit and refuse', () => {
    expect(
      readAttendanceDrawerActions({
        record: autoClosed,
        pendingFix: {
          proposedCheckInAt: null,
          proposedCheckOutAt: EVENING.endsAt,
        },
        canManage: true,
      }),
    ).toEqual({
      approve: { kind: 'FIX', checkInAt: null, checkOutAt: EVENING.endsAt },
      canEdit: true,
      canRefuse: true,
    });
  });

  it('closes a forgotten check-out at the scheduled end when nobody asked', () => {
    expect(
      readAttendanceDrawerActions({
        record: autoClosed,
        pendingFix: null,
        canManage: true,
      }),
    ).toEqual({
      approve: { kind: 'CLOSE_AT_END', checkOutAt: EVENING.endsAt },
      canEdit: true,
      canRefuse: false,
    });
  });

  it('offers only an edit on a settled record', () => {
    expect(
      readAttendanceDrawerActions({
        record: { ...autoClosed, status: 'COMPLETED' },
        pendingFix: null,
        canManage: true,
      }),
    ).toEqual({ approve: null, canEdit: true, canRefuse: false });
  });

  it('offers nothing to a CS or on a locked record', () => {
    const none = { approve: null, canEdit: false, canRefuse: false };

    expect(
      readAttendanceDrawerActions({
        record: autoClosed,
        pendingFix: null,
        canManage: false,
      }),
    ).toEqual(none);
    expect(
      readAttendanceDrawerActions({
        record: { ...autoClosed, isEditable: false },
        pendingFix: null,
        canManage: true,
      }),
    ).toEqual(none);
  });
});

describe('readAutoCloseDelayMinutes', () => {
  it('reads the delay the tick used from the row, not the current setting', () => {
    expect(
      readAutoCloseDelayMinutes({
        endsAt: '2026-12-08T03:30:00.000Z',
        autoClosedAt: '2026-12-08T03:33:20.000Z',
      }),
    ).toBe(3);
  });

  it('has nothing to measure without an end', () => {
    expect(
      readAutoCloseDelayMinutes({
        endsAt: null,
        autoClosedAt: '2026-12-08T03:33:20.000Z',
      }),
    ).toBeNull();
  });
});
