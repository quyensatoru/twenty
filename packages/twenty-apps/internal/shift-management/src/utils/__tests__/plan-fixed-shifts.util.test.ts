import { describe, expect, it } from 'vitest';

import { type ShiftTemplateRow } from '../../types/shift-template-row';
import { type SpecialDayRow } from '../../types/special-day-row';
import { planFixedShifts } from '../plan-fixed-shifts.util';

type PlannerTemplate = Parameters<
  typeof planFixedShifts
>[0]['templates'][number];

const WEEK_START = '2026-12-07';

const buildTemplate = (
  overrides: Partial<ShiftTemplateRow> = {},
): PlannerTemplate => ({
  id: 'template-evening',
  name: 'Tối',
  code: 'TC-TT-T',
  startTime: '19:00',
  endTime: '24:00',
  dayKind: 'WEEKDAY',
  isActive: true,
  fixedMemberIds: ['member-a', 'member-b'],
  ...overrides,
});

const buildHoliday = (
  date: string,
  multiplier: number,
): Pick<SpecialDayRow, 'kind' | 'month' | 'day' | 'date' | 'multiplier'> => ({
  kind: 'SPECIFIC',
  month: null,
  day: null,
  date,
  multiplier,
});

const buildExisting = (
  date: string,
  memberId: string | null,
  shiftTemplateId = 'template-evening',
  source: string | null = 'FIXED',
): Parameters<typeof planFixedShifts>[0]['existing'][number] => ({
  shiftTemplateId,
  date,
  memberId,
  source,
});

const plan = (overrides: Partial<Parameters<typeof planFixedShifts>[0]> = {}) =>
  planFixedShifts({
    weekStart: WEEK_START,
    templates: [buildTemplate()],
    existing: [],
    holidays: [],
    ...overrides,
  });

describe('planFixedShifts', () => {
  it('plans Tối Monday to Friday for 2 fixed members as 10 drafts', () => {
    const drafts = plan();

    expect(drafts).toHaveLength(10);
    expect([...new Set(drafts.map((draft) => draft.date))]).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ]);
    expect(
      drafts.filter((draft) => draft.memberId === 'member-a'),
    ).toHaveLength(5);
    expect(
      drafts.filter((draft) => draft.memberId === 'member-b'),
    ).toHaveLength(5);
  });

  it('stamps a fixed, upcoming draft with the template snapshot and instants', () => {
    const [firstDraft] = plan({
      templates: [buildTemplate({ fixedMemberIds: ['member-a'] })],
    });

    expect(firstDraft).toEqual({
      name: 'TC-TT-T 2026-12-07',
      date: '2026-12-07',
      memberId: 'member-a',
      shiftTemplateId: 'template-evening',
      templateCode: 'TC-TT-T',
      templateName: 'Tối',
      startTime: '19:00',
      endTime: '24:00',
      startsAt: '2026-12-07T12:00:00.000Z',
      endsAt: '2026-12-07T17:00:00.000Z',
      status: 'UPCOMING',
      source: 'FIXED',
      rateMultiplier: null,
      generationKey: 'template-evening|2026-12-07|member-a',
    });
  });

  it('plans nothing on a second run once the first drafts exist', () => {
    const firstRun = plan();
    const secondRun = plan({
      existing: firstRun,
    });

    expect(secondRun).toEqual([]);
  });

  it('plans only what is missing when some rows already exist', () => {
    const drafts = plan({
      existing: [buildExisting('2026-12-08', 'member-a')],
    });

    expect(drafts).toHaveLength(9);
    expect(
      drafts.some(
        (draft) => draft.date === '2026-12-08' && draft.memberId === 'member-a',
      ),
    ).toBe(false);
  });

  it('does not plan a row back for a member whose row was cancelled', () => {
    // An existing row carries no status on purpose: a leave request cancels
    // the row, and regenerating it would undo the leave.
    const drafts = plan({
      templates: [buildTemplate({ fixedMemberIds: ['member-a'] })],
      existing: [buildExisting('2026-12-09', 'member-a')],
    });

    expect(drafts.map((draft) => draft.date)).not.toContain('2026-12-09');
    expect(drafts).toHaveLength(4);
  });

  it('keys rows by template id, so two templates sharing a code are independent', () => {
    const mainNight = buildTemplate({
      id: 'template-night',
      name: 'Đêm',
      code: 'TC-TT-D',
      startTime: '00:00',
      endTime: '05:00',
      fixedMemberIds: ['member-a'],
    });
    const extraNight = buildTemplate({
      id: 'template-night-extra',
      name: 'Đêm (thêm)',
      code: 'TC-TT-D',
      startTime: '00:00',
      endTime: '05:00',
      fixedMemberIds: ['member-a'],
    });

    const drafts = plan({
      templates: [mainNight, extraNight],
      existing: [buildExisting('2026-12-07', 'member-a', 'template-night')],
    });

    expect(drafts).toHaveLength(9);
    expect(drafts.filter((draft) => draft.date === '2026-12-07')).toEqual([
      expect.objectContaining({
        shiftTemplateId: 'template-night-extra',
        templateName: 'Đêm (thêm)',
      }),
    ]);
  });

  it('plans one draft when a member id is listed twice', () => {
    const drafts = plan({
      templates: [buildTemplate({ fixedMemberIds: ['member-a', 'member-a'] })],
    });

    expect(drafts).toHaveLength(5);
  });

  it('puts the after-midnight night shift on the UTC evening before', () => {
    const [mondayNight] = plan({
      templates: [
        buildTemplate({
          id: 'template-night',
          code: 'TC-TT-D',
          startTime: '00:00',
          endTime: '05:00',
          fixedMemberIds: ['member-a'],
        }),
      ],
    });

    expect(mondayNight.date).toBe('2026-12-07');
    expect(mondayNight.startsAt).toBe('2026-12-06T17:00:00.000Z');
    expect(mondayNight.endsAt).toBe('2026-12-06T22:00:00.000Z');
  });

  it('applies the holiday multiplier of 24/11/2026 to that day only', () => {
    const drafts = plan({
      weekStart: '2026-11-23',
      holidays: [buildHoliday('2026-11-24', 2)],
    });

    expect(
      drafts
        .filter((draft) => draft.rateMultiplier === 2)
        .map((draft) => draft.date),
    ).toEqual(['2026-11-24', '2026-11-24']);
    expect(
      drafts
        .filter((draft) => draft.date !== '2026-11-24')
        .map((draft) => draft.rateMultiplier),
    ).toEqual([null, null, null, null, null, null, null, null]);
  });

  it('takes the highest multiplier when two holidays fall on one day', () => {
    const drafts = plan({
      holidays: [
        buildHoliday('2026-12-07', 1.5),
        buildHoliday('2026-12-07', 2),
      ],
    });

    expect(
      drafts.find((draft) => draft.date === '2026-12-07')?.rateMultiplier,
    ).toBe(2);
  });

  it('plans nothing for weekend, holiday OT, inactive or unkinded templates', () => {
    const drafts = plan({
      templates: [
        buildTemplate({ id: 'weekend', dayKind: 'WEEKEND' }),
        buildTemplate({ id: 'holiday-ot', dayKind: 'HOLIDAY_OT' }),
        buildTemplate({ id: 'inactive', isActive: false }),
        buildTemplate({ id: 'legacy', dayKind: null }),
      ],
    });

    expect(drafts).toEqual([]);
  });

  it('reads a null fixed member list as empty', () => {
    expect(
      plan({ templates: [buildTemplate({ fixedMemberIds: null })] }),
    ).toEqual([]);
  });

  describe('a fixed slot that is already occupied', () => {
    const datesOf = (drafts: { date: string }[]) =>
      drafts.map((draft) => draft.date);

    it('plans nothing back for a row freed to an open segment', () => {
      const drafts = plan({
        existing: [
          buildExisting('2026-12-08', null),
          buildExisting('2026-12-08', 'member-b'),
        ],
      });

      expect(datesOf(drafts)).not.toContain('2026-12-08');
      expect(drafts).toHaveLength(8);
    });

    it('plans nothing back for rows swapped to members who are not fixed', () => {
      const drafts = plan({
        existing: [
          buildExisting('2026-12-08', 'member-x'),
          buildExisting('2026-12-08', 'member-y'),
        ],
      });

      expect(datesOf(drafts)).not.toContain('2026-12-08');
      expect(drafts).toHaveLength(8);
    });

    it('keeps a departed member freed row from being filled by the remaining one', () => {
      // member-b left, so the caller passes only member-a as fixed.
      const drafts = plan({
        templates: [buildTemplate({ fixedMemberIds: ['member-a'] })],
        existing: [
          buildExisting('2026-12-08', 'member-a'),
          buildExisting('2026-12-08', null),
        ],
      });

      expect(datesOf(drafts)).not.toContain('2026-12-08');
      expect(drafts).toHaveLength(4);
    });

    it('plans a row for a newly added fixed member while the day has fewer fixed rows than members', () => {
      const drafts = plan({
        templates: [
          buildTemplate({
            fixedMemberIds: ['member-a', 'member-b', 'member-c'],
          }),
        ],
        existing: [
          buildExisting('2026-12-08', 'member-a'),
          buildExisting('2026-12-08', 'member-b'),
        ],
      });

      expect(
        drafts
          .filter((draft) => draft.date === '2026-12-08')
          .map((draft) => draft.memberId),
      ).toEqual(['member-c']);
    });

    it('stops topping a day up once its fixed rows reach the fixed members', () => {
      const drafts = plan({
        templates: [
          buildTemplate({
            fixedMemberIds: ['member-a', 'member-b', 'member-c'],
          }),
        ],
      });

      expect(drafts).toHaveLength(15);
      expect(
        planFixedShifts({
          weekStart: WEEK_START,
          templates: [
            buildTemplate({
              fixedMemberIds: ['member-a', 'member-b', 'member-c'],
            }),
          ],
          existing: drafts,
          holidays: [],
        }),
      ).toEqual([]);
    });

    it('does not let rows of another source occupy a fixed slot', () => {
      const drafts = plan({
        existing: [
          buildExisting('2026-12-08', 'member-x', 'template-evening', 'SELF'),
          buildExisting('2026-12-08', null, 'template-evening', null),
        ],
      });

      expect(datesOf(drafts).filter((date) => date === '2026-12-08')).toEqual([
        '2026-12-08',
        '2026-12-08',
      ]);
    });

    it('counts each template and day on its own', () => {
      const drafts = plan({
        templates: [
          buildTemplate(),
          buildTemplate({ id: 'template-night', code: 'TC-TT-D' }),
        ],
        existing: [
          buildExisting('2026-12-08', 'member-x'),
          buildExisting('2026-12-08', 'member-y'),
        ],
      });

      expect(
        drafts.filter(
          (draft) =>
            draft.date === '2026-12-08' &&
            draft.shiftTemplateId === 'template-evening',
        ),
      ).toEqual([]);
      expect(
        drafts.filter(
          (draft) =>
            draft.date === '2026-12-08' &&
            draft.shiftTemplateId === 'template-night',
        ),
      ).toHaveLength(2);
    });
  });

  it('rejects a week start that is not a Monday', () => {
    expect(() => plan({ weekStart: '2026-12-06' })).toThrow(/Monday/);
  });
});

describe('planFixedShifts with a manager assign made before generation', () => {
  const managerRow = (
    memberId: string,
    overrides: { status?: string; originShiftId?: string | null } = {},
  ) => ({
    ...buildExisting('2026-12-08', memberId, 'template-evening', 'MANAGER'),
    status: 'UPCOMING',
    originShiftId: null,
    ...overrides,
  });
  const tuesdayDrafts = (drafts: ReturnType<typeof plan>) =>
    drafts.filter((draft) => draft.date === '2026-12-08');

  it('adds no second holder to a one-person slot a manager already filled', () => {
    expect(
      tuesdayDrafts(
        plan({
          templates: [
            buildTemplate({ headcount: 1, fixedMemberIds: ['member-a'] }),
          ],
          existing: [managerRow('member-x')],
        }),
      ),
    ).toEqual([]);
  });

  it('fills only the seats the manager left', () => {
    expect(
      tuesdayDrafts(
        plan({
          templates: [buildTemplate({ headcount: 2 })],
          existing: [managerRow('member-x')],
        }),
      ).map((draft) => draft.memberId),
    ).toEqual(['member-a']);
  });

  it('ignores a cancelled assign and a piece taken from another row', () => {
    expect(
      tuesdayDrafts(
        plan({
          templates: [
            buildTemplate({ headcount: 1, fixedMemberIds: ['member-a'] }),
          ],
          existing: [
            managerRow('member-x', { status: 'CANCELLED' }),
            managerRow('member-y', { originShiftId: 'shift-root' }),
          ],
        }),
      ).map((draft) => draft.memberId),
    ).toEqual(['member-a']);
  });
});
