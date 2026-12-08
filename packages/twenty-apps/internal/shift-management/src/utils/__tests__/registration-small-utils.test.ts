import { describe, expect, it } from 'vitest';

import { addHoursToTime } from '../add-hours-to-time.util';
import {
  buildRegistrationShift,
  buildResizedSegment,
} from '../build-registration-shift.util';
import { buildShiftLossNotification } from '../build-shift-loss-notification.util';
import { formatIctDateTime } from '../format-ict-date-time.util';
import { parseDesiredSlots } from '../parse-desired-slots.util';
import { readRegistrationRequest } from '../read-registration-request.util';
import {
  buildRow,
  DEM_THEM,
  SATURDAY,
  WEEKEND_TOI_MUON,
} from './registration-fixtures';

describe('addHoursToTime', () => {
  it.each([
    ['00:00', 3, '03:00'],
    ['22:00', 2, '24:00'],
    ['22:00', 3, '01:00'],
    ['09:30', 2, '11:30'],
  ])('%s plus %ih is %s', (startTime, hours, expected) => {
    expect(addHoursToTime(startTime, hours)).toBe(expected);
  });
});

describe('buildRegistrationShift', () => {
  const now = new Date('2026-11-25T03:00:00Z');

  it('stamps the template window, instants, source and save time', () => {
    expect(
      buildRegistrationShift({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
        hours: undefined,
        memberId: 'member-1',
        source: 'SELF',
        holidays: [],
        now,
      }),
    ).toEqual({
      name: 'TC-CT-TM 2026-12-05',
      date: SATURDAY,
      memberId: 'member-1',
      shiftTemplateId: 'tpl-we-toi-muon',
      templateCode: 'TC-CT-TM',
      templateName: 'Tối muộn',
      startTime: '20:00',
      endTime: '24:00',
      startsAt: '2026-12-05T13:00:00.000Z',
      endsAt: '2026-12-05T17:00:00.000Z',
      status: 'UPCOMING',
      source: 'SELF',
      rateMultiplier: null,
      savedAt: '2026-11-25T03:00:00.000Z',
    });
  });

  it('ends a variable-length template after the chosen hours', () => {
    expect(
      buildRegistrationShift({
        template: DEM_THEM,
        date: '2026-12-01',
        hours: 3,
        memberId: 'member-1',
        source: 'MANAGER',
        holidays: [],
        now,
      }),
    ).toMatchObject({
      startTime: '00:00',
      endTime: '03:00',
      startsAt: '2026-11-30T17:00:00.000Z',
      endsAt: '2026-11-30T20:00:00.000Z',
      source: 'MANAGER',
    });
  });

  it('stamps a holiday multiplier above 1 and nothing otherwise', () => {
    const holidays = [
      {
        kind: 'SPECIFIC',
        month: null,
        day: null,
        date: SATURDAY,
        multiplier: 2,
      },
    ];
    const build = (date: string) =>
      buildRegistrationShift({
        template: WEEKEND_TOI_MUON,
        date,
        hours: undefined,
        memberId: 'member-1',
        source: 'SELF',
        holidays,
        now,
      }).rateMultiplier;

    expect(build(SATURDAY)).toBe(2);
    expect(build('2026-12-06')).toBeNull();
  });

  it('resizes a segment from its own start', () => {
    expect(
      buildResizedSegment({ date: '2026-12-01', startTime: '00:00', hours: 2 }),
    ).toEqual({ endTime: '02:00', endsAt: '2026-11-30T19:00:00.000Z' });
  });
});

describe('readRegistrationRequest', () => {
  const now = new Date('2026-12-03T05:00:00Z');
  const cs = { workspaceMemberId: 'member-1', role: 'CS' as const };
  const manager = { workspaceMemberId: 'manager-1', role: 'MANAGER' as const };
  const read = (
    overrides: Partial<Parameters<typeof readRegistrationRequest>[0]> = {},
  ) =>
    readRegistrationRequest({
      weekStart: '2026-12-07',
      memberId: undefined,
      access: cs,
      defaultsToRegistrationWeek: false,
      now,
      ...overrides,
    });

  it('defaults to the registration week and to the caller', () => {
    expect(
      read({ weekStart: undefined, defaultsToRegistrationWeek: true }),
    ).toEqual({ ok: true, weekStart: '2026-12-07', memberId: 'member-1' });
  });

  it('requires a week on a save', () => {
    expect(read({ weekStart: undefined })).toEqual({
      ok: false,
      reason: 'INVALID',
      error: 'weekStart is required.',
    });
  });

  it.each(['2026-12-08', '2026-13-07', 'next week', 5, '2026-02-30'])(
    'refuses %s as a week',
    (weekStart) => {
      expect(read({ weekStart })).toEqual({
        ok: false,
        reason: 'INVALID',
        error: 'weekStart must be a Monday (YYYY-MM-DD).',
      });
    },
  );

  it('keeps a CS to themself and a manager free to name anyone', () => {
    expect(read({ memberId: 'member-2' })).toEqual({
      ok: false,
      reason: 'FORBIDDEN',
    });
    expect(read({ access: manager, memberId: 'member-2' })).toEqual({
      ok: true,
      weekStart: '2026-12-07',
      memberId: 'member-2',
    });
    expect(read({ memberId: 'member-1' })).toMatchObject({ ok: true });
  });

  it('refuses a memberId that is not text', () => {
    expect(read({ memberId: 7 })).toEqual({
      ok: false,
      reason: 'INVALID',
      error: 'memberId must be text.',
    });
  });

  it('opens only next week to a CS, but any week to a manager', () => {
    expect(read({ weekStart: '2026-12-14' })).toEqual({
      ok: false,
      reason: 'INVALID',
      error: 'Registration for this week is not open yet.',
    });
    expect(read({ weekStart: '2026-11-30' })).toMatchObject({ ok: true });
    expect(read({ access: manager, weekStart: '2026-12-14' })).toMatchObject({
      ok: true,
    });
  });
});

describe('parseDesiredSlots', () => {
  it('keeps templateId, date and an optional hours', () => {
    expect(
      parseDesiredSlots([
        { templateId: 't1', date: '2026-12-05' },
        { templateId: 't2', date: '2026-12-01', hours: 3, extra: 'dropped' },
        { templateId: 't3', date: '2026-12-02', hours: null },
      ]),
    ).toEqual({
      ok: true,
      slots: [
        { templateId: 't1', date: '2026-12-05' },
        { templateId: 't2', date: '2026-12-01', hours: 3 },
        { templateId: 't3', date: '2026-12-02' },
      ],
    });
  });

  it.each([
    [undefined, 'slots must be a list.'],
    ['x', 'slots must be a list.'],
    [[null], 'Every slot needs a templateId and a date.'],
    [
      [{ templateId: 't', date: '5/12' }],
      'Every slot needs a templateId and a date.',
    ],
    [
      [{ templateId: '', date: '2026-12-05' }],
      'Every slot needs a templateId and a date.',
    ],
    [
      [{ templateId: 't', date: '2026-12-05', hours: '3' }],
      'hours must be a number.',
    ],
    [
      [{ templateId: 't', date: '2026-12-05', hours: NaN }],
      'hours must be a number.',
    ],
  ])('refuses %j', (value, error) => {
    expect(parseDesiredSlots(value)).toEqual({ ok: false, error });
  });
});

describe('formatIctDateTime', () => {
  it.each([
    ['2026-12-04T06:40:00Z', '13:40 04/12'],
    ['2026-12-04T18:05:00Z', '01:05 05/12'],
    ['2026-12-31T17:00:00Z', '00:00 01/01'],
  ])('writes %s as %s in ICT', (instant, expected) => {
    expect(formatIctDateTime(new Date(instant))).toBe(expected);
  });
});

describe('buildShiftLossNotification', () => {
  // Registered Wednesday 25/11 10:00 ICT.
  const row = {
    ...buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY }),
    savedAt: '2026-11-25T03:00:00.000Z',
  };
  // Friday 04/12 14:00 ICT.
  const now = new Date('2026-12-04T07:00:00Z');

  it('tells managers, and the CTV group only for a late loss', () => {
    const late = buildShiftLossNotification({
      memberName: 'An',
      shift: row,
      loss: { kind: 'CANCELLED' },
      isLateCancel: true,
      now,
    });
    const early = buildShiftLossNotification({
      memberName: 'An',
      shift: row,
      loss: { kind: 'CANCELLED' },
      isLateCancel: false,
      now,
    });

    expect(late.managers).toEqual({
      title: 'Huỷ sát giờ: An bỏ ca Tối muộn 05/12',
      body: 'Ca TC-CT-TM 20:00–24:00 ngày 05/12 đã bỏ đăng kí, ô ca thành trống. Số giờ trống: 4h. Đăng kí lúc 10:00 25/11, huỷ lúc 14:00 04/12. Còn 30 giờ tới ca.',
      link: `#tab=schedule&shift=${row.id}`,
    });
    expect(late.ctvGroup).toEqual({
      title: 'Cần người nhận thay: ca Tối muộn 05/12',
      body: '20:00–24:00 (TC-CT-TM) đang trống. Ai nhận được, bấm Nhận thay.',
      link: `#tab=requests&shift=${row.id}`,
    });
    expect(early.managers.title).toBe('An bỏ ca Tối muộn 05/12');
    expect(early.ctvGroup).toBeNull();
  });

  it('carries who, which shift, the freed hours, when it was registered, when it was cancelled and how long is left', () => {
    const { managers } = buildShiftLossNotification({
      memberName: 'An',
      shift: row,
      loss: { kind: 'CANCELLED' },
      isLateCancel: false,
      now: new Date('2026-12-02T13:00:00Z'),
    });

    expect(managers.title).toContain('An');
    expect(managers.title).toContain('Tối muộn');
    expect(managers.title).toContain('05/12');
    expect(managers.body).toContain('Số giờ trống: 4h');
    expect(managers.body).toContain('Đăng kí lúc 10:00 25/11');
    expect(managers.body).toContain('huỷ lúc 20:00 02/12');
    expect(managers.body).toContain('Còn 72 giờ tới ca');
  });

  it('skips the registration time of a legacy row that has none', () => {
    const { managers } = buildShiftLossNotification({
      memberName: 'An',
      shift: { ...row, savedAt: null },
      loss: { kind: 'CANCELLED' },
      isLateCancel: false,
      now,
    });

    expect(managers.body).toContain('Số giờ trống: 4h. Huỷ lúc 14:00 04/12.');
    expect(managers.body).not.toContain('Đăng kí lúc');
  });

  it('describes a shortened shift and offers only the freed hours to the group', () => {
    const night = {
      ...buildRow({
        template: DEM_THEM,
        date: '2026-12-01',
        endTime: '04:00',
      }),
      savedAt: '2026-11-25T03:00:00.000Z',
    };

    const result = buildShiftLossNotification({
      memberName: null,
      shift: night,
      loss: { kind: 'SHRUNK', newEndTime: '02:00' },
      isLateCancel: true,
      now: new Date('2026-11-30T05:00:00Z'),
    });

    expect(result.managers.title).toBe(
      'Huỷ sát giờ: Một CS giảm giờ ca Đêm (thêm) 01/12',
    );
    expect(result.managers.body).toBe(
      'Ca TC-TT-D ngày 01/12 giảm từ 00:00–04:00 xuống 00:00–02:00, 02:00–04:00 thành trống. Số giờ trống: 2h. Đăng kí lúc 10:00 25/11, huỷ lúc 12:00 30/11. Còn 12 giờ tới ca.',
    );
    expect(result.ctvGroup?.body).toBe(
      '02:00–04:00 (TC-TT-D) đang trống. Ai nhận được, bấm Nhận thay.',
    );
  });

  it('counts only the hours given back in this save for a shrink', () => {
    const night = buildRow({
      template: DEM_THEM,
      date: '2026-12-01',
      endTime: '03:30',
    });

    const { managers } = buildShiftLossNotification({
      memberName: 'An',
      shift: night,
      loss: { kind: 'SHRUNK', newEndTime: '02:00' },
      isLateCancel: false,
      now: new Date('2026-11-27T05:00:00Z'),
    });

    expect(managers.body).toContain('Số giờ trống: 1.5h');
  });
});
