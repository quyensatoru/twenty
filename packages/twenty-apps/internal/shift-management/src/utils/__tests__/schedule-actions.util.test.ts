import { describe, expect, it } from 'vitest';

import { buildOtShift } from '../build-ot-shift.util';
import { mergeShiftSettings } from '../merge-shift-settings.util';
import {
  formatIctMinuteKey,
  planAssignNotice,
  planEmptySlotsReminder,
  planNotSubmittedReminder,
  planOtNotice,
} from '../plan-schedule-notifications.util';
import { validateScheduleAssign } from '../validate-schedule-assign.util';
import { validateScheduleOt } from '../validate-schedule-ot.util';
import {
  buildScheduleRow,
  buildSplitLateSaturday,
  CHIEU,
  DEM_THEM,
  FRIDAY,
  ictInstant,
  NOW,
  OT_TEMPLATE,
  SATURDAY,
  SUNDAY,
  THURSDAY,
  TOI,
  WEEKEND_SANG_SOM,
  WEEKEND_TOI_MUON,
} from './schedule-fixtures';

const SETTINGS = mergeShiftSettings(null);
const ACTIVE = { isActive: true };

describe('validateScheduleAssign', () => {
  const assign = (
    overrides: Partial<Parameters<typeof validateScheduleAssign>[0]> = {},
  ) =>
    validateScheduleAssign({
      template: WEEKEND_TOI_MUON,
      date: SATURDAY,
      memberId: 'xuan',
      member: ACTIVE,
      slotRows: [],
      memberRows: [],
      settings: SETTINGS,
      now: NOW,
      ...overrides,
    });

  it('assigns an active member to an empty required slot without warnings', () => {
    expect(assign()).toEqual({ ok: true, warnings: [], exceedsMaximum: false });
  });

  it('refuses a member who is not active', () => {
    expect(assign({ member: null })).toMatchObject({
      ok: false,
      error: { message: 'This person is not an active CS Shift member.' },
    });
  });

  it('refuses a slot the template does not offer, or an optional one', () => {
    expect(assign({ template: CHIEU })).toMatchObject({
      ok: false,
      error: { message: '{template} is not offered on {date}.' },
    });
    expect(assign({ template: DEM_THEM, date: FRIDAY })).toMatchObject({
      ok: false,
      error: { message: 'Only required shifts are assigned here.' },
    });
  });

  it('refuses a slot that has started', () => {
    expect(assign({ template: CHIEU, date: THURSDAY })).toMatchObject({
      ok: false,
      error: { message: 'This shift has already started.' },
    });
  });

  it('sends an open piece to the claim route', () => {
    expect(
      assign({
        template: WEEKEND_SANG_SOM,
        date: SUNDAY,
        slotRows: [
          buildScheduleRow({
            template: WEEKEND_SANG_SOM,
            date: SUNDAY,
            memberId: null,
            status: 'OPEN',
            startTime: '06:00',
          }),
        ],
      }),
    ).toMatchObject({
      ok: false,
      error: {
        message:
          'Part of this shift is waiting for cover. Assign that piece instead.',
      },
    });
  });

  it.each(['HELD', 'OPEN'] as const)(
    'sends a seat split into pieces (%s rest, cancelled first piece) to the claim route',
    (rest) => {
      expect(assign({ slotRows: buildSplitLateSaturday(rest) })).toMatchObject({
        ok: false,
        error: {
          message:
            'Part of this shift is waiting for cover. Assign that piece instead.',
        },
      });
    },
  );

  it('sends a whole dropped registration to the claim route, but not one taken back since', () => {
    const dropped = buildScheduleRow({
      template: WEEKEND_TOI_MUON,
      date: SATURDAY,
      memberId: 'vy',
      source: 'SELF',
      status: 'CANCELLED',
      cancelledAt: ictInstant(THURSDAY, '13:40'),
    });
    const retaken = buildScheduleRow({
      template: WEEKEND_TOI_MUON,
      date: SATURDAY,
      memberId: 'linh',
      source: 'SELF',
      savedAt: ictInstant(THURSDAY, '14:00'),
    });

    expect(assign({ slotRows: [dropped] })).toMatchObject({
      ok: false,
      error: {
        message:
          'Part of this shift is waiting for cover. Assign that piece instead.',
      },
    });
    expect(assign({ slotRows: [dropped, retaken] })).toMatchObject({
      ok: false,
      error: { message: '{template} on {date} is already taken.' },
    });
  });

  it('refuses a slot already held, but fills the second seat of a two-person shift', () => {
    const held = buildScheduleRow({
      template: WEEKEND_TOI_MUON,
      date: SATURDAY,
      memberId: 'vy',
    });

    expect(assign({ slotRows: [held] })).toMatchObject({
      ok: false,
      error: { message: '{template} on {date} is already taken.' },
    });
    expect(
      assign({
        template: TOI,
        date: FRIDAY,
        slotRows: [
          buildScheduleRow({ template: TOI, date: FRIDAY, memberId: 'vy' }),
        ],
      }),
    ).toMatchObject({ ok: true });
  });

  it('refuses an overlap with the member own live rows, not with a cancelled one', () => {
    const own = buildScheduleRow({
      template: OT_TEMPLATE,
      date: SATURDAY,
      memberId: 'xuan',
      source: 'OT',
    });

    expect(assign({ memberRows: [own] })).toMatchObject({
      ok: false,
      error: {
        message:
          'Overlaps a shift this person already has on {date} {startTime}–{endTime}.',
        values: { date: '05/12', startTime: '21:00', endTime: '24:00' },
      },
    });
    expect(
      assign({ memberRows: [{ ...own, status: 'CANCELLED' }] }),
    ).toMatchObject({ ok: true });
  });

  it('only warns past the weekend maximum (manager override)', () => {
    const memberRows = [
      buildScheduleRow({
        template: WEEKEND_SANG_SOM,
        date: SATURDAY,
        memberId: 'xuan',
      }),
      buildScheduleRow({
        template: WEEKEND_SANG_SOM,
        date: SUNDAY,
        memberId: 'xuan',
      }),
      buildScheduleRow({
        template: WEEKEND_TOI_MUON,
        date: SUNDAY,
        memberId: 'xuan',
      }),
    ];

    expect(assign({ memberRows })).toEqual({
      ok: true,
      exceedsMaximum: true,
      warnings: [
        {
          message: 'More than {maximum} weekend shifts this week.',
          values: { maximum: 3 },
        },
      ],
    });
  });

  it('only warns when the member is not on the allowed list (spec 13)', () => {
    expect(
      assign({ template: { ...WEEKEND_TOI_MUON, allowedMemberIds: ['vy'] } }),
    ).toEqual({
      ok: true,
      exceedsMaximum: false,
      warnings: [
        { message: 'This person is not on the allowed list of this shift.' },
      ],
    });
  });
});

describe('validateScheduleOt', () => {
  const check = (
    overrides: Partial<Parameters<typeof validateScheduleOt>[0]> = {},
  ) =>
    validateScheduleOt({
      memberId: 'linh',
      member: ACTIVE,
      date: SATURDAY,
      startTime: '21:00',
      endTime: '24:00',
      template: null,
      memberRows: [],
      now: NOW,
      ...overrides,
    });

  it('accepts a window inside one day, up to 24:00', () => {
    expect(check()).toEqual({
      ok: true,
      date: SATURDAY,
      startTime: '21:00',
      endTime: '24:00',
      startsAt: ictInstant(SATURDAY, '21:00'),
      endsAt: ictInstant(SUNDAY, '00:00'),
    });
  });

  it.each([
    [{ date: '2026-02-31' }, 'date must be a date in the form YYYY-MM-DD.'],
    [{ startTime: '9:00' }, 'Start and end must be times in the form HH:mm.'],
    [{ startTime: '24:00' }, 'Start and end must be times in the form HH:mm.'],
    [
      { startTime: '22:00', endTime: '02:00' },
      'The OT must end after it starts, on the same day.',
    ],
    [{ template: CHIEU }, 'Pick an active OT template, or none.'],
    [
      { date: THURSDAY, startTime: '13:00', endTime: '16:00' },
      'This window has already started.',
    ],
    [{ member: null }, 'This person is not an active CS Shift member.'],
  ] as const)('refuses %o', (overrides, message) => {
    expect(check(overrides)).toMatchObject({ ok: false, error: { message } });
  });

  it('refuses an overlap with the member own live rows', () => {
    expect(
      check({
        memberRows: [
          buildScheduleRow({
            template: WEEKEND_TOI_MUON,
            date: SATURDAY,
            memberId: 'linh',
          }),
        ],
      }),
    ).toMatchObject({ ok: false, error: { values: { startTime: '20:00' } } });
  });
});

describe('buildOtShift', () => {
  it('codes a template-less OT as "OT" and stamps the holiday multiplier', () => {
    expect(
      buildOtShift({
        template: null,
        memberId: 'linh',
        date: '2027-01-01',
        startTime: '09:00',
        endTime: '12:00',
        startsAt: ictInstant('2027-01-01', '09:00'),
        endsAt: ictInstant('2027-01-01', '12:00'),
        holidays: [
          {
            kind: 'SPECIFIC',
            month: null,
            day: null,
            date: '2027-01-01',
            multiplier: 2,
          },
        ],
        now: NOW,
      }),
    ).toMatchObject({
      name: 'OT 2027-01-01',
      templateCode: 'OT',
      shiftTemplateId: null,
      source: 'OT',
      status: 'UPCOMING',
      rateMultiplier: 2,
      savedAt: NOW.toISOString(),
    });
  });

  it('carries the OT template it was planned on', () => {
    expect(
      buildOtShift({
        template: OT_TEMPLATE,
        memberId: 'linh',
        date: SATURDAY,
        startTime: '21:00',
        endTime: '24:00',
        startsAt: ictInstant(SATURDAY, '21:00'),
        endsAt: ictInstant(SUNDAY, '00:00'),
        holidays: [],
        now: NOW,
      }),
    ).toMatchObject({
      shiftTemplateId: OT_TEMPLATE.id,
      templateCode: 'TC-OT-21/24',
      rateMultiplier: null,
    });
  });
});

describe('schedule notifications', () => {
  const shift = {
    id: 'shift-9',
    date: SATURDAY,
    templateCode: 'TC-CT-TM',
    templateName: 'Tối muộn',
    startTime: '20:00',
    endTime: '24:00',
  };

  it('tells the assigned CS in Vietnamese, once per row', () => {
    expect(
      planAssignNotice({ shift, memberId: 'xuan', actorMemberId: 'boss' }),
    ).toEqual({
      kind: 'SHIFT_ASSIGNED',
      title: 'Bạn được gán ca Tối muộn T7 05/12',
      body: 'Quản lý đã gán bạn vào ca TC-CT-TM 20:00–24:00 ngày T7 05/12.',
      link: '#tab=my-shift&shift=shift-9',
      recipients: ['xuan'],
      includeCtvGroup: false,
      dedupeKey: 'assign:shift-9',
      actorMemberId: 'boss',
    });
  });

  it('names the holiday multiplier of an OT', () => {
    expect(
      planOtNotice({
        shift: { ...shift, startTime: '21:00' },
        memberId: 'linh',
        rateMultiplier: 2,
        actorMemberId: 'boss',
      }),
    ).toMatchObject({
      title: 'Bạn được thêm ca OT T7 05/12',
      body: 'Quản lý đã thêm ca OT 21:00–24:00 ngày T7 05/12 (ngày lễ ×2).',
      dedupeKey: 'ot:shift-9',
    });
  });

  it('keys a manual reminder by the ICT minute, so a double click sends once', () => {
    const second = new Date(NOW.getTime() + 30_000);
    const nextMinute = new Date(NOW.getTime() + 60_000);

    expect(formatIctMinuteKey(NOW)).toBe('2026-12-03T14:20');
    expect(formatIctMinuteKey(second)).toBe('2026-12-03T14:20');
    expect(formatIctMinuteKey(nextMinute)).toBe('2026-12-03T14:21');
  });

  it('posts the open slots to the CTV group only', () => {
    expect(
      planEmptySlotsReminder({
        weekStart: '2026-11-30',
        emptySlots: [
          {
            date: SATURDAY,
            templateLabel: 'Tối muộn 20:00–24:00',
            missingCount: 1,
          },
          {
            date: SUNDAY,
            templateLabel: 'Sáng sớm 04:00–08:00',
            missingCount: 2,
          },
        ],
        isRegistrationWeek: false,
        actorMemberId: 'boss',
        now: NOW,
      }),
    ).toEqual({
      kind: 'SCHEDULE_EMPTY_SLOTS',
      title: 'Cần người nhận ca tuần 30/11–06/12',
      body: [
        'Còn 3 chỗ ca bắt buộc trống:',
        '- T7 05/12 Tối muộn 20:00–24:00',
        '- CN 06/12 Sáng sớm 04:00–08:00 (thiếu 2)',
        'Ai nhận được, bấm Nhận thay ở tab Đơn từ trên CRM.',
      ].join('\n'),
      link: '#tab=requests',
      recipients: [],
      includeCtvGroup: true,
      dedupeKey: 'schedule-remind-empty:2026-11-30:2026-12-03T14:20',
      actorMemberId: 'boss',
    });
  });

  it('messages each CS who has not submitted with the Sunday reminder text', () => {
    expect(
      planNotSubmittedReminder({
        weekStart: '2026-12-07',
        deadline: ictInstant(SUNDAY, '23:59'),
        memberIds: ['xuan', 'linh'],
        actorMemberId: 'boss',
        now: NOW,
      }),
    ).toMatchObject({
      kind: 'REGISTRATION_REMINDER',
      title: 'Nhắc đăng kí ca tuần 07/12–13/12',
      body: 'Bạn chưa nộp đăng kí ca tuần sau. Hạn chót 23:59 06/12.',
      link: '#tab=register',
      recipients: ['xuan', 'linh'],
      includeCtvGroup: false,
      dedupeKey: 'schedule-remind-registration:2026-12-07:2026-12-03T14:20',
    });
  });
});
