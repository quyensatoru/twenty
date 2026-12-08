import { describe, expect, it } from 'vitest';

import { type AttendanceHistoryEntry } from '../../../../types/attendance-overview';
import {
  readAttendanceChip,
  readHistoryText,
  readWorkingText,
} from '../attendance-labels';

// Every action the server writes on a shift or one of its requests.
const SHIFT_HISTORY_ACTIONS = [
  'CHECK_IN',
  'CHECK_OUT',
  'AUTO_CLOSE',
  'MARK_ABSENT',
  'MARK_UNFILLED',
  'ATTENDANCE_EDIT',
  'ATTENDANCE_ADD',
  'CANCEL_SEEN',
  'REQUEST_CREATE',
  'REQUEST_APPROVE',
  'REQUEST_REJECT',
  'REQUEST_CANCEL',
  'REQUEST_DECLINE_SUBSTITUTE',
  'REQUEST_ASSIGN',
  'REQUEST_AUTO_APPROVE',
  'SHIFT_REGISTER',
  'SHIFT_EXTEND',
  'SHIFT_SHRINK',
  'SHIFT_CANCEL',
  'SHIFT_SHRINK_BY_MANAGER',
  'SHIFT_CANCEL_BY_MANAGER',
  'SHIFT_ASSIGN',
  'SHIFT_ADD_OT',
];

const entry = (action: string): AttendanceHistoryEntry => ({
  id: 'log-1',
  createdAt: '2026-12-08T03:00:00.000Z',
  action,
  entity: 'shift',
  actorMemberId: 'manager-1',
  actorName: 'Tim Apple',
  oldValue: null,
  newValue: null,
});

describe('readHistoryText', () => {
  it.each(SHIFT_HISTORY_ACTIONS)(
    'gives %s a sentence, not its code',
    (action) => {
      expect(readHistoryText(entry(action))).not.toContain(action);
    },
  );

  it('falls back to the code for an action it does not know', () => {
    expect(readHistoryText(entry('SOMETHING_NEW'))).toBe(
      'Tim Apple · SOMETHING_NEW',
    );
  });
});

describe('readWorkingText', () => {
  it('writes an OT of 20 minutes in hours and minutes, not as 0.33h', () => {
    expect(readWorkingText({ kind: 'MINUTES', minutes: 20 })).toBe('0h20');
  });

  it('writes a full shift as whole hours', () => {
    expect(readWorkingText({ kind: 'MINUTES', minutes: 300 })).toBe('5h');
  });
});

describe('readAttendanceChip', () => {
  const STARTS_AT = '2026-12-08T02:00:00.000Z';
  const upcoming = {
    status: 'UPCOMING',
    checkInLateMinutes: null,
    startsAt: STARTS_AT,
    checkInAt: null,
  } as const;
  const minutesAfterStart = (minutes: number) =>
    Date.parse(STARTS_AT) + minutes * 60_000;

  it('shows a started shift with no check-in as late, like the banner', () => {
    expect(readAttendanceChip(upcoming, false, minutesAfterStart(11))).toEqual({
      label: 'Not checked in · late 11 min',
      tone: 'orange',
    });
  });

  it('keeps a shift that has not started as upcoming', () => {
    expect(
      readAttendanceChip(upcoming, false, minutesAfterStart(-5)).label,
    ).toBe('Upcoming');
  });
});
