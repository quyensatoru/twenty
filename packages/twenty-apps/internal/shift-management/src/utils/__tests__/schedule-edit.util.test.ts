import { describe, expect, it } from 'vitest';

import { mergeShiftSettings } from '../merge-shift-settings.util';
import { planEditNotices } from '../plan-schedule-notifications.util';
import { validateScheduleEdit } from '../validate-schedule-edit.util';
import {
  buildScheduleRow,
  CHIEU,
  FRIDAY,
  NOW,
  OT_TEMPLATE,
  SATURDAY,
  SUNDAY,
  THURSDAY,
  WEEKEND_SANG_SOM,
  WEEKEND_TOI_MUON,
} from './schedule-fixtures';

const SETTINGS = mergeShiftSettings(null);
const ACTIVE = { isActive: true };

describe('validateScheduleEdit', () => {
  const shift = buildScheduleRow({
    template: WEEKEND_TOI_MUON,
    date: SATURDAY,
    memberId: 'huong',
    source: 'MANAGER',
  });

  const edit = (
    overrides: Partial<Parameters<typeof validateScheduleEdit>[0]> = {},
  ) =>
    validateScheduleEdit({
      shift,
      target: {
        memberId: 'xuan',
        date: SATURDAY,
        startTime: '20:00',
        endTime: '24:00',
      },
      template: WEEKEND_TOI_MUON,
      member: ACTIVE,
      slotRows: [],
      memberRows: [],
      hasOpenRequest: false,
      isSplit: false,
      isHoliday: false,
      settings: SETTINGS,
      now: NOW,
      ...overrides,
    });

  it('hands a shift that has not started to another CS', () => {
    expect(edit()).toMatchObject({
      ok: true,
      kind: 'UPDATE',
      date: SATURDAY,
      startTime: '20:00',
      endTime: '24:00',
      warnings: [],
    });
  });

  it('takes the CS off the shift', () => {
    expect(
      edit({
        target: { memberId: null, date: null, startTime: null, endTime: null },
      }),
    ).toEqual({ ok: true, kind: 'REMOVE' });
  });

  it('refuses a shift that has started or is not upcoming', () => {
    const started = buildScheduleRow({ template: CHIEU, date: THURSDAY });

    expect(edit({ shift: started })).toMatchObject({
      ok: false,
      error: {
        message:
          'Only a shift that has not started can be edited here. Fix worked hours in Attendance.',
      },
    });
    expect(edit({ shift: { ...shift, status: 'CANCELLED' } })).toMatchObject({
      ok: false,
    });
  });

  it('refuses a shift with a pending request', () => {
    expect(edit({ hasOpenRequest: true })).toMatchObject({
      ok: false,
      error: {
        message:
          'This shift has a pending request. Settle it in Requests first.',
      },
    });
  });

  it('moves the shift to another slot and day that is free', () => {
    expect(
      edit({
        template: WEEKEND_SANG_SOM,
        target: {
          memberId: 'huong',
          date: SUNDAY,
          startTime: '04:00',
          endTime: '08:00',
        },
      }),
    ).toMatchObject({ ok: true, kind: 'UPDATE', date: SUNDAY });
  });

  it('refuses a target slot someone else already holds', () => {
    expect(
      edit({
        template: WEEKEND_SANG_SOM,
        target: {
          memberId: 'huong',
          date: SUNDAY,
          startTime: '04:00',
          endTime: '08:00',
        },
        slotRows: [
          buildScheduleRow({
            template: WEEKEND_SANG_SOM,
            date: SUNDAY,
            memberId: 'lan',
          }),
        ],
      }),
    ).toMatchObject({
      ok: false,
      error: { message: '{template} on {date} is already taken.' },
    });
  });

  it('sends a seat freed by a cancel to its own assign', () => {
    expect(
      edit({
        template: WEEKEND_SANG_SOM,
        target: {
          memberId: 'huong',
          date: SUNDAY,
          startTime: '04:00',
          endTime: '08:00',
        },
        slotRows: [
          buildScheduleRow({
            template: WEEKEND_SANG_SOM,
            date: SUNDAY,
            memberId: 'lan',
            status: 'CANCELLED',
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

  it('refuses a template not offered on the day', () => {
    expect(
      edit({
        template: CHIEU,
        target: {
          memberId: 'huong',
          date: SATURDAY,
          startTime: '14:00',
          endTime: '19:00',
        },
      }),
    ).toMatchObject({
      ok: false,
      error: { message: '{template} is not offered on {date}.' },
    });
  });

  it('keeps the hours inside the template window', () => {
    expect(
      edit({
        target: {
          memberId: 'huong',
          date: SATURDAY,
          startTime: '21:00',
          endTime: '23:00',
        },
      }),
    ).toMatchObject({ ok: true, startTime: '21:00', endTime: '23:00' });
    expect(
      edit({
        target: {
          memberId: 'huong',
          date: SATURDAY,
          startTime: '19:00',
          endTime: '23:00',
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        message: 'The hours must stay inside {template} {startTime}–{endTime}.',
      },
    });
    expect(
      edit({
        target: {
          memberId: 'huong',
          date: SATURDAY,
          startTime: '23:00',
          endTime: '21:00',
        },
      }),
    ).toMatchObject({ ok: false });
  });

  it('refuses a CS who already works at that time', () => {
    expect(
      edit({
        memberRows: [
          buildScheduleRow({
            template: null,
            date: SATURDAY,
            memberId: 'xuan',
            startTime: '21:00',
            endTime: '22:00',
            source: 'OT',
          }),
        ],
      }),
    ).toMatchObject({
      ok: false,
      error: {
        message:
          'Overlaps a shift this person already has on {date} {startTime}–{endTime}.',
      },
    });
  });

  it('lets a split piece change hands but not hours', () => {
    expect(edit({ isSplit: true })).toMatchObject({ ok: true });
    expect(
      edit({
        isSplit: true,
        target: {
          memberId: 'xuan',
          date: SATURDAY,
          startTime: '21:00',
          endTime: '24:00',
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        message:
          'This shift was split by a takeover. Only its CS can be changed here.',
      },
    });
  });

  it('warns past the weekend maximum without refusing', () => {
    const sundayShift = buildScheduleRow({
      template: WEEKEND_SANG_SOM,
      date: SUNDAY,
      memberId: 'xuan',
    });

    expect(edit({ memberRows: [sundayShift] })).toMatchObject({
      ok: true,
      warnings: [],
    });
    expect(
      edit({ settings: { weekendShiftsMax: 1 }, memberRows: [sundayShift] }),
    ).toMatchObject({
      ok: true,
      warnings: [{ message: 'More than {maximum} weekend shifts this week.' }],
    });
  });

  it('lets an OT row move without a template', () => {
    expect(
      edit({
        shift: buildScheduleRow({
          template: null,
          date: FRIDAY,
          startTime: '21:00',
          endTime: '23:00',
          source: 'OT',
        }),
        template: null,
        target: {
          memberId: 'huong',
          date: FRIDAY,
          startTime: '20:00',
          endTime: '23:00',
        },
      }),
    ).toMatchObject({ ok: true, startTime: '20:00' });
  });

  it('moves an OT row on its OT template to an ordinary day', () => {
    expect(
      edit({
        shift: buildScheduleRow({
          template: OT_TEMPLATE,
          date: SATURDAY,
          source: 'OT',
        }),
        template: OT_TEMPLATE,
        target: {
          memberId: 'huong',
          date: FRIDAY,
          startTime: '20:00',
          endTime: '23:00',
        },
      }),
    ).toMatchObject({ ok: true, date: FRIDAY, startTime: '20:00' });
  });
});

describe('planEditNotices', () => {
  const before = {
    id: 'shift-1',
    date: SATURDAY,
    templateCode: 'TC-CT-TM',
    templateName: 'Tối muộn',
    startTime: '20:00',
    endTime: '24:00',
    memberId: 'huong',
  };

  it('tells the old CS and the new CS when the shift changes hands', () => {
    const notices = planEditNotices({
      before,
      after: { ...before, memberId: 'xuan' },
      actorMemberId: 'manager',
      now: NOW,
    });

    expect(notices.map((notice) => [notice.kind, notice.recipients])).toEqual([
      ['SHIFT_UNASSIGNED', ['huong']],
      ['SHIFT_ASSIGNED', ['xuan']],
    ]);
    expect(new Set(notices.map((notice) => notice.dedupeKey)).size).toBe(2);
  });

  it('tells only the old CS when nobody holds the shift now', () => {
    expect(
      planEditNotices({
        before,
        after: null,
        actorMemberId: 'manager',
        now: NOW,
      }),
    ).toMatchObject([{ kind: 'SHIFT_UNASSIGNED', recipients: ['huong'] }]);
  });

  it('tells the same CS what moved, and nothing when nothing did', () => {
    expect(
      planEditNotices({
        before,
        after: { ...before, startTime: '21:00' },
        actorMemberId: 'manager',
        now: NOW,
      }),
    ).toMatchObject([
      {
        kind: 'SHIFT_EDITED',
        recipients: ['huong'],
        body: 'Quản lý đã đổi ca Tối muộn 20:00–24:00 T7 05/12 thành Tối muộn 21:00–24:00 T7 05/12.',
      },
    ]);
    expect(
      planEditNotices({
        before,
        after: before,
        actorMemberId: 'manager',
        now: NOW,
      }),
    ).toEqual([]);
  });
});
