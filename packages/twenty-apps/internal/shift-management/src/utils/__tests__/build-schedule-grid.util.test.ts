import { describe, expect, it } from 'vitest';

import {
  buildScheduleMonthDays,
  buildScheduleTables,
  deriveScheduleItemState,
} from '../build-schedule-grid.util';
import { computeWeekCoverage } from '../compute-week-coverage.util';
import {
  buildScheduleRow,
  buildSplitLateSaturday,
  CHIEU,
  DEM,
  DEM_THEM,
  ictInstant,
  NAMES,
  NOW,
  OT_TEMPLATE,
  SATURDAY,
  SUNDAY,
  TEMPLATES,
  THURSDAY,
  TOI,
  WEEK_START,
  WEEKEND_SANG_SOM,
  WEEKEND_TOI_MUON,
} from './schedule-fixtures';

describe('deriveScheduleItemState', () => {
  const row = (overrides: Parameters<typeof buildScheduleRow>[0]) =>
    buildScheduleRow(overrides);

  it.each([
    [{ status: 'COMPLETED', checkInLateMinutes: 7 }, 'LATE'],
    [{ status: 'COMPLETED', checkInLateMinutes: null }, 'ON_TIME'],
    [{ status: 'IN_PROGRESS' }, 'ON_DUTY'],
    [{ status: 'AUTO_CLOSED' }, 'FORGOT_CHECK_OUT'],
    [{ status: 'ABSENT' }, 'ABSENT'],
    [{ status: 'UPCOMING', needsCover: true }, 'NEEDS_COVER'],
    [{ status: 'OPEN', memberId: null }, 'OPEN'],
    [{ status: 'UNFILLED', memberId: null }, 'OPEN'],
  ] as const)('reads %o as %s', (overrides, state) => {
    expect(
      deriveScheduleItemState(
        row({ template: CHIEU, date: THURSDAY, ...overrides }),
        NOW,
      ),
    ).toBe(state);
  });

  it('tells a future shift from one that started without a check-in', () => {
    expect(
      deriveScheduleItemState(row({ template: TOI, date: THURSDAY }), NOW),
    ).toBe('UPCOMING');
    expect(
      deriveScheduleItemState(row({ template: CHIEU, date: THURSDAY }), NOW),
    ).toBe('NOT_CHECKED_IN');
  });
});

describe('buildScheduleTables', () => {
  const lateCheckIn = buildScheduleRow({
    template: CHIEU,
    date: THURSDAY,
    memberId: 'huong',
    status: 'IN_PROGRESS',
    checkInAt: ictInstant(THURSDAY, '14:11'),
    checkInLateMinutes: 11,
  });
  const eveningOne = buildScheduleRow({
    template: TOI,
    date: THURSDAY,
    memberId: 'vy',
  });
  // AC-10: Vy dropped Saturday 20:00–24:00, saved 29/11, at 03/12 13:40.
  const droppedSaturday = buildScheduleRow({
    template: WEEKEND_TOI_MUON,
    date: SATURDAY,
    memberId: 'vy',
    source: 'SELF',
    status: 'CANCELLED',
    savedAt: ictInstant('2026-11-29', '10:00'),
    cancelledAt: ictInstant(THURSDAY, '13:40'),
    cancelledById: 'vy',
    isLateCancel: true,
  });
  const takeoverPiece = buildScheduleRow({
    template: WEEKEND_SANG_SOM,
    date: SUNDAY,
    memberId: 'xuan',
    source: 'TAKEOVER',
    startTime: '04:00',
    endTime: '06:00',
  });
  const openPiece = buildScheduleRow({
    template: WEEKEND_SANG_SOM,
    date: SUNDAY,
    memberId: null,
    status: 'OPEN',
    startTime: '06:00',
    endTime: '08:00',
  });
  const otRow = buildScheduleRow({
    template: OT_TEMPLATE,
    date: SATURDAY,
    memberId: 'linh',
    source: 'OT',
  });
  const rows = [
    lateCheckIn,
    eveningOne,
    droppedSaturday,
    takeoverPiece,
    openPiece,
    otRow,
  ];

  const build = (isManager: boolean) =>
    buildScheduleTables({
      weekStart: WEEK_START,
      templates: TEMPLATES,
      rows,
      now: NOW,
      memberNameById: NAMES,
      isManager,
    });

  const findCell = (
    table: ReturnType<typeof build>['weekday'],
    templateId: string,
    date: string,
  ) =>
    table.rows
      .find((row) => row.templateId === templateId)
      ?.cells.find((cell) => cell.date === date);

  it('orders the weekday rows by start time, required first, and adds an OT row only when used', () => {
    const { weekday, weekend } = build(true);

    expect(weekday.dates).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ]);
    expect(weekday.rows.map((row) => row.name)).toEqual([
      DEM.name,
      DEM_THEM.name,
      CHIEU.name,
      TOI.name,
    ]);
    expect(weekend.dates).toEqual([SATURDAY, SUNDAY]);
    expect(weekend.rows.map((row) => row.key)).toEqual([
      WEEKEND_SANG_SOM.id,
      WEEKEND_TOI_MUON.id,
      'other',
    ]);
  });

  it('shows a late check-in as on duty with its late minutes (AC-12)', () => {
    const [item] =
      findCell(build(true).weekday, CHIEU.id, THURSDAY)?.items ?? [];

    expect(item).toMatchObject({
      state: 'ON_DUTY',
      memberName: 'Hương ND',
      minutes: 300,
      lateMinutes: 11,
      isPartial: false,
    });
  });

  it('adds one empty line for the second person of a two-person shift', () => {
    const items = findCell(build(true).weekday, TOI.id, THURSDAY)?.items ?? [];

    expect(items.map((item) => item.state)).toEqual(['UPCOMING', 'EMPTY']);
    expect(items[1].missingCount).toBe(1);
  });

  it('names who dropped an emptied weekend slot, to a CS as well (AC-10)', () => {
    const managerItems =
      findCell(build(true).weekend, WEEKEND_TOI_MUON.id, SATURDAY)?.items ?? [];
    const memberItems =
      findCell(build(false).weekend, WEEKEND_TOI_MUON.id, SATURDAY)?.items ??
      [];

    expect(managerItems).toHaveLength(1);
    expect(managerItems[0]).toMatchObject({
      state: 'EMPTY',
      missingCount: 1,
      cancelTrail: {
        memberName: 'Vy NMK',
        cancelledAt: ictInstant(THURSDAY, '13:40'),
      },
    });
    expect(memberItems).toEqual(managerItems);
  });

  it('case B: shows the dropped first piece next to the open rest, no whole empty seat', () => {
    const items =
      findCell(
        buildScheduleTables({
          weekStart: WEEK_START,
          templates: TEMPLATES,
          rows: buildSplitLateSaturday('OPEN'),
          now: NOW,
          memberNameById: NAMES,
          isManager: false,
        }).weekend,
        WEEKEND_TOI_MUON.id,
        SATURDAY,
      )?.items ?? [];

    expect(
      items.map((item) => [
        item.state,
        `${item.startTime}–${item.endTime}`,
        item.isPartial,
        item.cancelTrail?.memberName ?? null,
      ]),
    ).toEqual([
      ['OPEN', '22:00–24:00', true, null],
      ['EMPTY', '20:00–22:00', true, 'Vy NMK'],
    ]);
  });

  it('shows a takeover piece as partial and its open rest without a second empty line', () => {
    const items =
      findCell(build(true).weekend, WEEKEND_SANG_SOM.id, SUNDAY)?.items ?? [];

    expect(
      items.map((item) => [item.state, item.startTime, item.isPartial]),
    ).toEqual([
      ['UPCOMING', '04:00', true],
      ['OPEN', '06:00', true],
    ]);
  });

  it('marks an untaken optional slot as optional, never empty', () => {
    const items =
      findCell(build(true).weekday, DEM_THEM.id, THURSDAY)?.items ?? [];

    expect(items.map((item) => item.state)).toEqual(['OPTIONAL']);
  });

  it('lists who may take a template for a manager and nobody for a member', () => {
    const managerRow = build(true).weekday.rows.find(
      (row) => row.templateId === DEM_THEM.id,
    );
    const memberRow = build(false).weekday.rows.find(
      (row) => row.templateId === DEM_THEM.id,
    );

    expect(managerRow?.allowedMemberNames).toEqual(['Linh LT1']);
    expect(memberRow?.allowedMemberNames).toEqual([]);
  });

  it('puts OT on the row of its own day kind', () => {
    const other = build(true).weekend.rows.find((row) => row.key === 'other');

    expect(other?.cells[0].items.map((item) => item.memberName)).toEqual([
      'Linh LT1',
    ]);
    expect(build(true).weekday.rows.some((row) => row.key === 'other')).toBe(
      false,
    );
  });
});

describe('buildScheduleMonthDays', () => {
  it('counts the required slots of each day and lists who holds what', () => {
    const rows = [
      buildScheduleRow({ template: CHIEU, date: THURSDAY, memberId: 'huong' }),
      buildScheduleRow({ template: TOI, date: THURSDAY, memberId: 'vy' }),
      buildScheduleRow({
        template: TOI,
        date: THURSDAY,
        memberId: 'linh',
        status: 'CANCELLED',
      }),
    ];
    const { cells } = computeWeekCoverage({
      weekStart: WEEK_START,
      templates: TEMPLATES,
      shifts: rows,
      now: NOW,
    });
    const [day] = buildScheduleMonthDays({
      dates: [THURSDAY],
      cells,
      rows,
      templates: TEMPLATES,
      now: NOW,
      memberNameById: NAMES,
    });

    // Đêm 1 + Chiều 1 + Tối 2 are required; Chiều and one Tối seat are held.
    expect(day).toMatchObject({ requiredSlots: 4, filledSlots: 2 });
    expect(day.items.map((item) => item.memberName)).toEqual([
      'Hương ND',
      'Vy NMK',
    ]);
  });
});
