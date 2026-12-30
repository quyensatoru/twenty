import { describe, expect, it } from 'vitest';

import {
  buildFixedWeek,
  buildRow,
  CHIEU,
  DEM_THEM,
  SATURDAY,
  SUNDAY,
  WEEKDAY_DATES,
  WEEKEND_SANG,
  WEEKEND_TOI_MUON,
} from '../../../../../utils/__tests__/registration-fixtures';
import { buildSlotKey } from '../../../../../utils/registration-rows.util';
import {
  buildExtraNightGrid,
  buildFixedDays,
  buildWeekendGrid,
  countOpenRequiredSeats,
  isRegistrationOpen,
  readSharedFixedShift,
  type RegistrationCell,
} from '../registration-grid.util';
import { buildInitialPicks, removePick } from '../registration-picks.util';
import {
  AFTER_WEEK_START,
  buildOverview,
  OPEN_NOW,
  OVERVIEW_TEMPLATES,
  toOverviewRow,
  toTeamRow,
} from './registration-overview-fixtures';

const fixedRows = buildFixedWeek().map((row) => toOverviewRow(row, 'FIXED'));
const savedSaturday = toOverviewRow(
  buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY }),
  'EDITABLE',
);
const heldSunday = buildRow({
  template: WEEKEND_SANG,
  date: SUNDAY,
  memberId: 'member-2',
});
const savedNight = toOverviewRow(
  buildRow({ template: DEM_THEM, date: '2026-12-01', endTime: '03:00' }),
  'EDITABLE',
);

const findCell = (
  rows: { cells: RegistrationCell[] }[],
  templateId: string,
  date: string,
): RegistrationCell => {
  const cell = rows
    .flatMap((row) => row.cells)
    .find((candidate) => candidate.key === buildSlotKey(templateId, date));

  if (cell === undefined) {
    throw new Error(`No cell ${templateId} ${date}`);
  }

  return cell;
};

describe('buildWeekendGrid', () => {
  const overview = buildOverview({
    myRows: [...fixedRows, savedSaturday],
    teamRows: [toTeamRow(heldSunday, 'Bình')],
  });

  it('draws 2 days per weekend template, sorted by start time', () => {
    const rows = buildWeekendGrid({
      overview,
      picks: buildInitialPicks(overview),
      role: 'CS',
      now: OPEN_NOW,
    });

    expect(rows.map((row) => row.template.startTime)).toEqual([
      '08:00',
      '12:00',
      '16:00',
      '20:00',
    ]);
    expect(rows.every((row) => row.cells.length === 2)).toBe(true);
  });

  it('marks own, held and open cells', () => {
    const rows = buildWeekendGrid({
      overview,
      picks: buildInitialPicks(overview),
      role: 'CS',
      now: OPEN_NOW,
    });

    expect(findCell(rows, WEEKEND_TOI_MUON.id, SATURDAY)).toMatchObject({
      status: 'MINE',
      canRemove: true,
      hours: 4,
    });
    expect(findCell(rows, WEEKEND_SANG.id, SUNDAY)).toMatchObject({
      status: 'TAKEN',
      holders: [{ memberId: 'member-2', name: 'Bình', hours: 4 }],
      freeSeats: 0,
    });
    expect(findCell(rows, WEEKEND_SANG.id, SATURDAY)).toMatchObject({
      status: 'OPEN',
      canAdd: true,
      freeSeats: 1,
    });
  });

  it('shows a dropped saved cell as restorable', () => {
    const picks = removePick(
      buildInitialPicks(overview),
      buildSlotKey(WEEKEND_TOI_MUON.id, SATURDAY),
    );
    const cell = findCell(
      buildWeekendGrid({ overview, picks, role: 'CS', now: OPEN_NOW }),
      WEEKEND_TOI_MUON.id,
      SATURDAY,
    );

    expect(cell).toMatchObject({ status: 'DROPPED', canRestore: true });
  });

  it('in a started week offers no free cell and keeps a started row', () => {
    const closed = buildOverview({
      myRows: [...fixedRows, { ...savedSaturday, canCancel: false }],
      isEditable: false,
    });
    const rows = buildWeekendGrid({
      overview: closed,
      picks: buildInitialPicks(closed),
      role: 'CS',
      now: AFTER_WEEK_START,
    });

    expect(findCell(rows, WEEKEND_SANG.id, SATURDAY)).toMatchObject({
      status: 'CLOSED',
      canAdd: false,
    });
    expect(findCell(rows, WEEKEND_TOI_MUON.id, SATURDAY)).toMatchObject({
      status: 'MINE',
      canRemove: false,
    });
  });

  it('counts the required seats still open after the own picks', () => {
    const rows = buildWeekendGrid({
      overview,
      picks: buildInitialPicks(overview),
      role: 'CS',
      now: OPEN_NOW,
    });

    // 8 seats: one held by Bình, one picked by the member.
    expect(countOpenRequiredSeats(rows)).toBe(6);
  });
});

describe('buildExtraNightGrid', () => {
  it('is empty when the route sent no extra night template (AC-6)', () => {
    const overview = buildOverview({
      templates: OVERVIEW_TEMPLATES.filter(
        (template) => template.id !== DEM_THEM.id,
      ),
    });

    expect(
      buildExtraNightGrid({ overview, picks: {}, role: 'CS', now: OPEN_NOW }),
    ).toEqual([]);
  });

  it('offers 2h to 4h on a picked night, open cells on the other weekdays', () => {
    const overview = buildOverview({ myRows: [savedNight] });
    const [row] = buildExtraNightGrid({
      overview,
      picks: buildInitialPicks(overview),
      role: 'CS',
      now: OPEN_NOW,
    });

    expect(row.cells.map((cell) => cell.date)).toEqual(WEEKDAY_DATES);
    expect(row.cells.map((cell) => cell.status)).toEqual([
      'OPEN',
      'MINE',
      'OPEN',
      'OPEN',
      'OPEN',
    ]);
    expect(row.cells[1]).toMatchObject({
      hours: 3,
      hourOptions: [
        { hours: 2, isEnabled: true },
        { hours: 3, isEnabled: true },
        { hours: 4, isEnabled: true },
      ],
    });
  });

  it('in a started week only lets a saved night shrink', () => {
    const overview = buildOverview({ myRows: [savedNight], isEditable: false });
    const [row] = buildExtraNightGrid({
      overview,
      picks: buildInitialPicks(overview),
      role: 'CS',
      now: AFTER_WEEK_START,
    });

    expect(row.cells[1].hourOptions).toEqual([
      { hours: 2, isEnabled: true },
      { hours: 3, isEnabled: true },
      { hours: 4, isEnabled: false },
    ]);
    expect(row.cells[0].status).toBe('CLOSED');
  });

  it('locks the hours of a night that has started', () => {
    const overview = buildOverview({
      myRows: [{ ...savedNight, canCancel: false }],
    });
    const [row] = buildExtraNightGrid({
      overview,
      picks: buildInitialPicks(overview),
      role: 'CS',
      now: OPEN_NOW,
    });

    expect(row.cells[1].canRemove).toBe(false);
    expect(row.cells[1].hourOptions.every((option) => !option.isEnabled)).toBe(
      true,
    );
  });
});

describe('isRegistrationOpen', () => {
  const overview = buildOverview();

  it('closes for a CS once the week starts but not for a manager', () => {
    expect(isRegistrationOpen({ overview, role: 'CS', now: OPEN_NOW })).toBe(
      true,
    );
    expect(
      isRegistrationOpen({ overview, role: 'CS', now: AFTER_WEEK_START }),
    ).toBe(false);
    expect(
      isRegistrationOpen({ overview, role: 'MANAGER', now: AFTER_WEEK_START }),
    ).toBe(true);
  });
});

describe('fixed shifts', () => {
  it('lists Monday to Friday with each day’s fixed rows', () => {
    const days = buildFixedDays(
      buildOverview({ myRows: [fixedRows[0], fixedRows[2], savedSaturday] }),
    );

    expect(days.map((day) => day.rows.length)).toEqual([1, 0, 1, 0, 0]);
  });

  it('names the fixed shift only when every fixed row shares it', () => {
    expect(readSharedFixedShift(fixedRows)).toEqual({
      templateName: CHIEU.name,
      templateCode: CHIEU.code,
      startTime: '14:00',
      endTime: '19:00',
    });

    const otherWindow = toOverviewRow(
      buildRow({
        template: CHIEU,
        date: WEEKDAY_DATES[0],
        source: 'FIXED',
        endTime: '18:00',
      }),
      'FIXED',
    );

    expect(readSharedFixedShift([...fixedRows, otherWindow])).toBeNull();
    expect(readSharedFixedShift([])).toBeNull();
  });
});
