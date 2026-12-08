import { describe, expect, it } from 'vitest';

import { computeWeekCoverage } from '../compute-week-coverage.util';
import { computeShiftInstants } from '../shift-instant.util';

type CoverageInput = Parameters<typeof computeWeekCoverage>[0];
type CoverageTemplate = CoverageInput['templates'][number];
type CoverageShift = CoverageInput['shifts'][number];

const WEEK_START = '2026-12-07';
const NOW = new Date('2026-12-06T03:00:00Z');

const buildTemplate = (
  overrides: Partial<CoverageTemplate> = {},
): CoverageTemplate => ({
  id: 'template-afternoon',
  startTime: '14:00',
  endTime: '19:00',
  dayKind: 'WEEKDAY',
  isActive: true,
  isRequired: true,
  headcount: 1,
  ...overrides,
});

const buildShift = ({
  templateId = 'template-afternoon',
  date = '2026-12-07',
  startTime,
  endTime,
  memberId = 'member-a',
  status = 'UPCOMING',
}: {
  templateId?: string;
  date?: string;
  startTime: string;
  endTime: string;
  memberId?: string | null;
  status?: string;
}): CoverageShift => ({
  shiftTemplateId: templateId,
  date,
  memberId,
  status,
  ...computeShiftInstants({ date, startTime, endTime }),
});

const coverage = (overrides: Partial<CoverageInput> = {}) =>
  computeWeekCoverage({
    weekStart: WEEK_START,
    templates: [buildTemplate()],
    shifts: [],
    now: NOW,
    ...overrides,
  });

const mondayCell = (result: ReturnType<typeof coverage>) =>
  result.cells.find((cell) => cell.date === '2026-12-07')!;

describe('computeWeekCoverage', () => {
  it('counts a Chiều slot covered 14-17 and 17-19 by two people as filled', () => {
    const result = coverage({
      shifts: [
        buildShift({
          startTime: '14:00',
          endTime: '17:00',
          memberId: 'member-a',
        }),
        buildShift({
          startTime: '17:00',
          endTime: '19:00',
          memberId: 'member-b',
        }),
      ],
    });

    expect(mondayCell(result)).toMatchObject({
      filledUnits: 1,
      status: 'FILLED',
      memberIds: ['member-a', 'member-b'],
    });
    expect(result.filledSlots).toBe(1);
    expect(result.emptySlots).toHaveLength(4);
    expect(result.emptySlots.map((slot) => slot.date)).not.toContain(
      '2026-12-07',
    );
  });

  it('leaves a Chiều slot empty when a gap remains inside its window', () => {
    const result = coverage({
      shifts: [
        buildShift({ startTime: '14:00', endTime: '17:00' }),
        buildShift({
          startTime: '18:00',
          endTime: '19:00',
          memberId: 'member-b',
        }),
      ],
    });

    expect(mondayCell(result)).toMatchObject({
      filledUnits: 0,
      status: 'PARTIAL',
    });
    expect(result.emptySlots).toContainEqual({
      shiftTemplateId: 'template-afternoon',
      date: '2026-12-07',
      unitIndex: 0,
    });
  });

  it('reports a slot nobody holds as EMPTY', () => {
    expect(mondayCell(coverage())).toMatchObject({
      filledUnits: 0,
      status: 'EMPTY',
      memberIds: [],
    });
  });

  it('fills one unit of a two-person Tối and leaves the other empty', () => {
    const result = coverage({
      templates: [
        buildTemplate({
          id: 'template-evening',
          startTime: '19:00',
          endTime: '24:00',
          headcount: 2,
        }),
      ],
      shifts: [
        buildShift({
          templateId: 'template-evening',
          startTime: '19:00',
          endTime: '24:00',
          memberId: 'member-a',
        }),
        buildShift({
          templateId: 'template-evening',
          startTime: '19:00',
          endTime: '22:00',
          memberId: 'member-b',
        }),
      ],
    });

    expect(mondayCell(result)).toMatchObject({
      headcount: 2,
      filledUnits: 1,
      status: 'PARTIAL',
    });
    expect(result.requiredSlots).toBe(10);
    expect(result.filledSlots).toBe(1);
    expect(result.emptySlots).toContainEqual({
      shiftTemplateId: 'template-evening',
      date: '2026-12-07',
      unitIndex: 1,
    });
    expect(result.emptySlots).toHaveLength(9);
  });

  it('counts one member holding two overlapping rows once', () => {
    const result = coverage({
      templates: [buildTemplate({ headcount: 2 })],
      shifts: [
        buildShift({ startTime: '14:00', endTime: '19:00' }),
        buildShift({ startTime: '15:00', endTime: '19:00' }),
      ],
    });

    expect(mondayCell(result).filledUnits).toBe(1);
  });

  it('counts a fixed row whose member has not submitted anything (edge 9)', () => {
    const fixedRow = {
      ...buildShift({ startTime: '14:00', endTime: '19:00' }),
      source: 'FIXED',
    };

    expect(mondayCell(coverage({ shifts: [fixedRow] }))).toMatchObject({
      filledUnits: 1,
      status: 'FILLED',
    });
  });

  it.each(['CANCELLED', 'OPEN', 'UNFILLED', 'ABSENT'])(
    'does not count a %s row as cover',
    (status) => {
      const result = coverage({
        shifts: [buildShift({ startTime: '14:00', endTime: '19:00', status })],
      });

      expect(mondayCell(result)).toMatchObject({
        filledUnits: 0,
        status: 'EMPTY',
      });
    },
  );

  it.each(['UPCOMING', 'IN_PROGRESS', 'COMPLETED', 'AUTO_CLOSED'])(
    'counts a %s row as cover',
    (status) => {
      const result = coverage({
        shifts: [buildShift({ startTime: '14:00', endTime: '19:00', status })],
      });

      expect(mondayCell(result).filledUnits).toBe(1);
    },
  );

  it('does not count an open segment with no member', () => {
    const result = coverage({
      shifts: [
        buildShift({ startTime: '14:00', endTime: '19:00', memberId: null }),
      ],
    });

    expect(mondayCell(result).filledUnits).toBe(0);
  });

  it('ignores legacy rows without startsAt or endsAt', () => {
    const legacyRow: CoverageShift = {
      shiftTemplateId: 'template-afternoon',
      date: '2026-12-07',
      memberId: 'member-a',
      status: 'COMPLETED',
      startsAt: null,
      endsAt: null,
    };

    expect(() => coverage({ shifts: [legacyRow] })).not.toThrow();
    expect(mondayCell(coverage({ shifts: [legacyRow] })).filledUnits).toBe(0);
  });

  it('matches rows by template id and date only', () => {
    const result = coverage({
      shifts: [
        buildShift({
          templateId: 'another-template',
          startTime: '14:00',
          endTime: '19:00',
        }),
        buildShift({
          date: '2026-12-08',
          startTime: '14:00',
          endTime: '19:00',
        }),
      ],
    });

    expect(mondayCell(result).filledUnits).toBe(0);
    expect(
      result.cells.find((cell) => cell.date === '2026-12-08')?.filledUnits,
    ).toBe(1);
  });

  it('puts a weekday template on Monday to Friday and a weekend one on Saturday and Sunday', () => {
    const result = coverage({
      templates: [
        buildTemplate({ id: 'weekday' }),
        buildTemplate({ id: 'weekend', dayKind: 'WEEKEND' }),
      ],
    });

    expect(
      result.cells
        .filter((cell) => cell.shiftTemplateId === 'weekday')
        .map((cell) => cell.date),
    ).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ]);
    expect(
      result.cells
        .filter((cell) => cell.shiftTemplateId === 'weekend')
        .map((cell) => cell.date),
    ).toEqual(['2026-12-12', '2026-12-13']);
    expect(result.requiredSlots).toBe(7);
  });

  it('skips inactive, holiday OT and unkinded templates', () => {
    const result = coverage({
      templates: [
        buildTemplate({ id: 'inactive', isActive: false }),
        buildTemplate({ id: 'holiday-ot', dayKind: 'HOLIDAY_OT' }),
        buildTemplate({ id: 'legacy', dayKind: null }),
      ],
    });

    expect(result).toEqual({
      requiredSlots: 0,
      filledSlots: 0,
      emptySlots: [],
      cells: [],
    });
  });

  it('gives an optional template cells but keeps it out of the totals', () => {
    const result = coverage({
      templates: [buildTemplate({ id: 'extra-night', isRequired: false })],
    });

    expect(result.cells).toHaveLength(5);
    expect(result.cells.every((cell) => !cell.isRequired)).toBe(true);
    expect(result.requiredSlots).toBe(0);
    expect(result.emptySlots).toEqual([]);
  });

  it('measures a night shift against its after-midnight window', () => {
    const result = coverage({
      templates: [
        buildTemplate({
          id: 'template-night',
          startTime: '00:00',
          endTime: '05:00',
        }),
      ],
      shifts: [
        buildShift({
          templateId: 'template-night',
          startTime: '00:00',
          endTime: '05:00',
        }),
      ],
    });

    expect(mondayCell(result)).toMatchObject({
      startsAt: '2026-12-06T17:00:00.000Z',
      endsAt: '2026-12-06T22:00:00.000Z',
      filledUnits: 1,
    });
  });

  it('flags a cell as upcoming only until its window starts', () => {
    const duringMondayAfternoon = new Date('2026-12-07T08:00:00Z');
    const result = coverage({ now: duringMondayAfternoon });

    expect(mondayCell(result).isUpcoming).toBe(false);
    expect(
      result.cells.find((cell) => cell.date === '2026-12-08')?.isUpcoming,
    ).toBe(true);
  });

  it('orders cells by day, then by start time', () => {
    const result = coverage({
      templates: [
        buildTemplate({ id: 'evening', startTime: '19:00', endTime: '24:00' }),
        buildTemplate({ id: 'afternoon' }),
      ],
    });

    expect(
      result.cells.slice(0, 4).map((cell) => [cell.date, cell.shiftTemplateId]),
    ).toEqual([
      ['2026-12-07', 'afternoon'],
      ['2026-12-07', 'evening'],
      ['2026-12-08', 'afternoon'],
      ['2026-12-08', 'evening'],
    ]);
  });
});
