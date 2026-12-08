import { describe, expect, it } from 'vitest';

import { type AttendanceRowView } from '../../types/attendance-shift-row';
import { buildAttendanceCsv } from '../build-attendance-csv.util';
import {
  countAttendanceFilters,
  isAttendanceFilter,
  matchesAttendanceFilter,
} from '../filter-attendance-rows.util';
import { isRealIsoDate } from '../is-real-iso-date.util';
import { readAttendancePunch } from '../read-attendance-punch.util';
import { readAttendanceQuery } from '../read-attendance-query.util';
import { readManualSegmentHours } from '../read-manual-segment-hours.util';
import { getMonthOfIctDate } from '../timesheet-month.util';
import {
  checkAttendanceEditable,
  hasPunchChange,
  validateAttendancePunches,
} from '../validate-attendance-edit.util';

const NOW = new Date('2026-12-09T10:00:00+07:00');

describe('readAttendancePunch', () => {
  it.each([
    ['2026-12-08T19:02:00+07:00', '2026-12-08T12:02:00.000Z'],
    ['2026-12-08T12:02:00Z', '2026-12-08T12:02:00.000Z'],
    ['2026-12-08T12:02Z', '2026-12-08T12:02:00.000Z'],
    ['2026-12-08T12:02:00.5+00:00', '2026-12-08T12:02:00.500Z'],
  ])('normalizes %s to UTC', (value, punch) => {
    expect(readAttendancePunch(value, 'checkInAt')).toEqual({
      ok: true,
      punch,
    });
  });

  it('keeps an absent punch and a cleared one apart', () => {
    expect(readAttendancePunch(undefined, 'checkInAt')).toEqual({
      ok: true,
      punch: undefined,
    });
    expect(readAttendancePunch(null, 'checkInAt')).toEqual({
      ok: true,
      punch: null,
    });
  });

  it.each([
    '2026-12-08T19:02:00',
    '2026-12-08',
    '19:02',
    'yesterday',
    '2026-13-45T10:00:00Z',
    '',
    42,
    {},
  ])('refuses %j, naming the field', (value) => {
    expect(readAttendancePunch(value, 'checkOutAt')).toEqual({
      ok: false,
      error:
        '{field} must be a date and time with a time zone, like 2026-12-08T19:02:00+07:00.',
      values: { field: 'checkOutAt' },
    });
  });
});

describe('isRealIsoDate', () => {
  it.each(['2026-12-08', '2028-02-29'])('accepts %s', (value) => {
    expect(isRealIsoDate(value)).toBe(true);
  });

  it.each([
    '2026-02-29',
    '2026-02-31',
    '2026-12-8',
    '08-12-2026',
    '',
    20261208,
  ])('refuses %j', (value) => {
    expect(isRealIsoDate(value)).toBe(false);
  });
});

describe('getMonthOfIctDate', () => {
  it('is the month of the ICT date, whatever time the shift ends', () => {
    expect(getMonthOfIctDate('2026-11-30')).toBe('2026-11');
    expect(getMonthOfIctDate('2026-12-01')).toBe('2026-12');
  });
});

describe('checkAttendanceEditable', () => {
  const editable = {
    status: 'COMPLETED',
    memberId: 'member-1',
    startsAt: '2026-12-08T07:00:00.000Z',
    endsAt: '2026-12-08T12:00:00.000Z',
  };

  it('hands back the instants of a held segment', () => {
    expect(checkAttendanceEditable(editable)).toEqual({
      ok: true,
      startsAt: editable.startsAt,
      endsAt: editable.endsAt,
    });
  });

  it('refuses a legacy row before anything else', () => {
    expect(
      checkAttendanceEditable({ ...editable, startsAt: null, memberId: null }),
    ).toMatchObject({
      ok: false,
      error:
        'This shift has no scheduled start and end time, so attendance cannot be recorded.',
    });
  });

  it.each(['CANCELLED', 'OPEN', 'UNFILLED'])('refuses a %s row', (status) => {
    expect(checkAttendanceEditable({ ...editable, status }).ok).toBe(false);
  });
});

describe('validateAttendancePunches', () => {
  const CHECK_IN = '2026-12-08T12:02:00.000Z';
  const CHECK_OUT = '2026-12-08T17:00:00.000Z';

  it('accepts a pair in order, a lone check-in and an empty pair', () => {
    expect(
      validateAttendancePunches({
        checkInAt: CHECK_IN,
        checkOutAt: CHECK_OUT,
        now: NOW,
      }),
    ).toEqual({ ok: true });
    expect(
      validateAttendancePunches({
        checkInAt: CHECK_IN,
        checkOutAt: null,
        now: NOW,
      }),
    ).toEqual({ ok: true });
    expect(
      validateAttendancePunches({
        checkInAt: null,
        checkOutAt: null,
        now: NOW,
      }),
    ).toEqual({ ok: true });
  });

  it('refuses a check-out at or before the check-in', () => {
    for (const checkOutAt of [CHECK_IN, '2026-12-08T11:00:00.000Z']) {
      expect(
        validateAttendancePunches({
          checkInAt: CHECK_IN,
          checkOutAt,
          now: NOW,
        }),
      ).toEqual({
        ok: false,
        error: 'The check-out must be after the check-in.',
      });
    }
  });

  it('accepts a punch at the current instant and refuses one after it', () => {
    expect(
      validateAttendancePunches({
        checkInAt: NOW.toISOString(),
        checkOutAt: null,
        now: NOW,
      }),
    ).toEqual({ ok: true });
    expect(
      validateAttendancePunches({
        checkInAt: new Date(NOW.getTime() + 1000).toISOString(),
        checkOutAt: null,
        now: NOW,
      }),
    ).toMatchObject({ ok: false });
  });
});

describe('hasPunchChange', () => {
  const shift = {
    checkInAt: '2026-12-08T12:02:00.000Z',
    checkOutAt: null,
  };

  it('compares instants, not spellings', () => {
    expect(
      hasPunchChange({
        shift,
        checkInAt: '2026-12-08T12:02:00Z',
        checkOutAt: null,
      }),
    ).toBe(false);
  });

  it('sees a changed, added or cleared punch', () => {
    expect(
      hasPunchChange({
        shift,
        checkInAt: '2026-12-08T12:03:00.000Z',
        checkOutAt: null,
      }),
    ).toBe(true);
    expect(
      hasPunchChange({
        shift,
        checkInAt: shift.checkInAt,
        checkOutAt: '2026-12-08T17:00:00.000Z',
      }),
    ).toBe(true);
    expect(hasPunchChange({ shift, checkInAt: null, checkOutAt: null })).toBe(
      true,
    );
  });
});

describe('attendance filters', () => {
  const base = {
    status: 'COMPLETED',
    checkInLateMinutes: null,
    isManuallyEdited: false,
  };

  it('matches each chip on its own signal', () => {
    expect(matchesAttendanceFilter(base, 'ALL')).toBe(true);
    expect(
      matchesAttendanceFilter({ ...base, checkInLateMinutes: 6 }, 'LATE'),
    ).toBe(true);
    expect(matchesAttendanceFilter(base, 'LATE')).toBe(false);
    expect(
      matchesAttendanceFilter(
        { ...base, status: 'AUTO_CLOSED' },
        'MISSED_PUNCH',
      ),
    ).toBe(true);
    expect(
      matchesAttendanceFilter({ ...base, status: 'ABSENT' }, 'MISSED_PUNCH'),
    ).toBe(false);
    expect(
      matchesAttendanceFilter({ ...base, status: 'ABSENT' }, 'ABSENT'),
    ).toBe(true);
    expect(
      matchesAttendanceFilter({ ...base, isManuallyEdited: true }, 'MANUAL'),
    ).toBe(true);
  });

  it('counts every chip over the same rows', () => {
    expect(
      countAttendanceFilters([
        base,
        { ...base, checkInLateMinutes: 6, isManuallyEdited: true },
        { ...base, status: 'ABSENT' },
      ]),
    ).toEqual({ ALL: 3, LATE: 1, MISSED_PUNCH: 0, ABSENT: 1, MANUAL: 1 });
  });

  it('only knows the five chips', () => {
    expect(isAttendanceFilter('MISSED_PUNCH')).toBe(true);
    expect(isAttendanceFilter('late')).toBe(false);
    expect(isAttendanceFilter(undefined)).toBe(false);
  });
});

describe('readAttendanceQuery', () => {
  it('defaults to the ICT week, so Sunday night is still the old week', () => {
    expect(
      readAttendanceQuery({}, new Date('2026-12-13T23:30:00+07:00')),
    ).toMatchObject({
      ok: true,
      fromDate: '2026-12-07',
      toDate: '2026-12-13',
      filter: 'ALL',
      memberId: null,
      shiftTemplateId: null,
    });
  });

  it('accepts exactly the longest range and refuses one day more', () => {
    expect(
      readAttendanceQuery(
        { fromDate: '2026-11-01', toDate: '2027-01-01' },
        NOW,
      ),
    ).toMatchObject({ ok: true });
    expect(
      readAttendanceQuery(
        { fromDate: '2026-11-01', toDate: '2027-01-02' },
        NOW,
      ),
    ).toMatchObject({
      ok: false,
      error: 'The date range can be at most {maximumDays} days.',
      values: { maximumDays: 62 },
    });
  });

  it('reads the optional member and template ids, an empty one as none', () => {
    expect(
      readAttendanceQuery(
        { memberId: 'member-1', shiftTemplateId: '', filter: 'LATE' },
        NOW,
      ),
    ).toMatchObject({
      ok: true,
      memberId: 'member-1',
      shiftTemplateId: null,
      filter: 'LATE',
    });
  });
});

describe('readManualSegmentHours', () => {
  const fixed = {
    id: 'template-1',
    name: 'Ca tối',
    code: 'SAE-TT-T',
    startTime: '19:00',
    endTime: '24:00',
    dayKind: 'WEEKDAY',
    headcount: 2,
    allowedMemberIds: null,
    minHours: null,
    maxHours: null,
  };
  const variable = { ...fixed, minHours: 1, maxHours: 5 };

  it('lets any template run its whole window without hours', () => {
    expect(
      readManualSegmentHours({
        template: fixed,
        date: '2026-12-08',
        hours: undefined,
      }),
    ).toEqual({ ok: true, hours: undefined });
    expect(
      readManualSegmentHours({
        template: variable,
        date: '2026-12-08',
        hours: undefined,
      }),
    ).toEqual({ ok: true, hours: undefined });
  });

  it.each([1, 3, 5])('accepts %s h on a 1-5 h template', (hours) => {
    expect(
      readManualSegmentHours({ template: variable, date: '2026-12-08', hours }),
    ).toEqual({ ok: true, hours });
  });

  it.each([0, 6, 2.5])('refuses %s h on a 1-5 h template', (hours) => {
    expect(
      readManualSegmentHours({ template: variable, date: '2026-12-08', hours }),
    ).toMatchObject({ ok: false });
  });

  it('refuses hours on a fixed-length template', () => {
    expect(
      readManualSegmentHours({ template: fixed, date: '2026-12-08', hours: 3 }),
    ).toEqual({
      ok: false,
      error: '{template} on {date} has a fixed length.',
      values: { template: 'SAE-TT-T', date: '2026-12-08' },
    });
  });
});

describe('buildAttendanceCsv', () => {
  const view = (
    overrides: Partial<AttendanceRowView> = {},
  ): AttendanceRowView => ({
    id: 'shift-1',
    date: '2026-12-08',
    status: 'UPCOMING',
    memberId: 'member-1',
    memberName: 'An Nguyễn',
    shiftTemplateId: 'template-1',
    templateCode: 'SAE-TT-C',
    templateName: 'Ca chiều',
    startTime: '14:00',
    endTime: '19:00',
    startsAt: '2026-12-08T07:00:00.000Z',
    endsAt: '2026-12-08T12:00:00.000Z',
    checkInAt: null,
    checkOutAt: null,
    checkInLateMinutes: null,
    workingMinutes: null,
    attendanceSource: null,
    isManuallyEdited: false,
    autoClosedAt: null,
    handoverNote: null,
    ...overrides,
  });

  const readLines = (csv: string): string[] =>
    csv.replace('﻿', '').trimEnd().split('\n');

  it('leaves the cells of a punch that does not exist empty', () => {
    expect(readLines(buildAttendanceCsv([view()]))[1]).toBe(
      '2026-12-08,SAE-TT-C,An Nguyễn,,,,,Sắp tới,,',
    );
  });

  it('writes ICT wall-clock punches, decimal hours and the hand-edit mark', () => {
    expect(
      readLines(
        buildAttendanceCsv([
          view({
            status: 'COMPLETED',
            checkInAt: '2026-12-08T12:02:00.000Z',
            checkOutAt: '2026-12-08T17:00:00.000Z',
            checkInLateMinutes: null,
            workingMinutes: 270,
            attendanceSource: 'MANUAL',
            isManuallyEdited: true,
          }),
        ]),
      )[1],
    ).toBe(
      '2026-12-08,SAE-TT-C,An Nguyễn,2026-12-08 19:02,2026-12-09 00:00,4.5,,Hoàn thành,Thủ công,Có',
    );
  });

  it('falls back to the member id and the raw status of an unknown one', () => {
    expect(
      readLines(
        buildAttendanceCsv([
          view({ memberName: null, templateCode: null, status: 'MYSTERY' }),
        ]),
      )[1],
    ).toBe('2026-12-08,Ca chiều,member-1,,,,,MYSTERY,,');
  });
});
