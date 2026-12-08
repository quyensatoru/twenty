import { describe, expect, it } from 'vitest';

import { applyAttendanceEdit } from '../apply-attendance-edit.util';
import { computeShiftInstants } from '../shift-instant.util';
import {
  buildNightShift,
  buildShift,
  ictInstant,
  NIGHT_SHIFT_DATE,
  SETTINGS,
  SHIFT_DATE,
} from './attendance-fixtures';

const EVENING = buildShift({
  templateCode: 'SAE-TT-T',
  startTime: '19:00',
  endTime: '24:00',
  ...computeShiftInstants({
    date: SHIFT_DATE,
    startTime: '19:00',
    endTime: '24:00',
  }),
});
const EVENING_WINDOW = {
  startsAt: EVENING.startsAt as string,
  endsAt: EVENING.endsAt as string,
};
const NIGHT = buildNightShift();
const NIGHT_WINDOW = {
  startsAt: NIGHT.startsAt as string,
  endsAt: NIGHT.endsAt as string,
};
const CHECK_IN = ictInstant('19:02').toISOString();
const MIDNIGHT = ictInstant('00:00', NIGHT_SHIFT_DATE).toISOString();

const edit = (
  status: string,
  checkInAt: string | null,
  checkOutAt: string | null,
  window = EVENING_WINDOW,
) =>
  applyAttendanceEdit({
    shift: { status, ...window },
    checkInAt,
    checkOutAt,
    settings: SETTINGS,
  });

describe('applyAttendanceEdit', () => {
  it('sets a missing 24:00 check-out on a 19:00-24:00 row: 5h, completed, hand edited (AC-3, AC-15)', () => {
    const patch = edit('IN_PROGRESS', CHECK_IN, MIDNIGHT);

    expect(patch).toEqual({
      checkInAt: CHECK_IN,
      checkOutAt: MIDNIGHT,
      status: 'COMPLETED',
      workingMinutes: 300,
      checkInLateMinutes: null,
      isManuallyEdited: true,
      attendanceSource: 'MANUAL',
    });
  });

  it('turns an auto-closed row with 0 minutes into a completed one once both punches exist (AC-14)', () => {
    const patch = edit('AUTO_CLOSED', CHECK_IN, MIDNIGHT);

    expect(patch).toMatchObject({ status: 'COMPLETED', workingMinutes: 300 });
  });

  it('keeps an auto-closed row closed while the check-out is still missing', () => {
    expect(edit('AUTO_CLOSED', CHECK_IN, null)).toMatchObject({
      status: 'AUTO_CLOSED',
      workingMinutes: 0,
      checkOutAt: null,
      isManuallyEdited: true,
    });
  });

  it('completes an absent row that gets a full punch pair', () => {
    expect(edit('ABSENT', CHECK_IN, MIDNIGHT)).toMatchObject({
      status: 'COMPLETED',
      workingMinutes: 300,
    });
  });

  it('records the late minutes of the new check-in, never lowering the minutes', () => {
    const lateCheckIn = ictInstant('19:11').toISOString();

    expect(edit('IN_PROGRESS', lateCheckIn, MIDNIGHT)).toMatchObject({
      checkInLateMinutes: 11,
      workingMinutes: 300,
    });
  });

  it('pays only up to an early check-out (edge 12)', () => {
    expect(
      edit('IN_PROGRESS', CHECK_IN, ictInstant('23:30').toISOString()),
    ).toMatchObject({ status: 'COMPLETED', workingMinutes: 270 });
  });

  it('reads the night shift against its own instants', () => {
    expect(
      edit(
        'IN_PROGRESS',
        ictInstant('00:01', NIGHT_SHIFT_DATE).toISOString(),
        ictInstant('05:00', NIGHT_SHIFT_DATE).toISOString(),
        NIGHT_WINDOW,
      ),
    ).toMatchObject({ status: 'COMPLETED', workingMinutes: 300 });
  });

  it('takes a cleared punch pair back to an unpunched shift', () => {
    expect(edit('COMPLETED', null, null)).toMatchObject({
      status: 'UPCOMING',
      workingMinutes: null,
      checkInLateMinutes: null,
      checkInAt: null,
      checkOutAt: null,
    });
  });
});
