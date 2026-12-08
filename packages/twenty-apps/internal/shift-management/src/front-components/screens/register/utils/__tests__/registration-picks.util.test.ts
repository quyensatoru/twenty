import { describe, expect, it } from 'vitest';

import {
  buildFixedWeek,
  buildRow,
  CHIEU,
  DEM_THEM,
  SATURDAY,
  SUNDAY,
  WEEKEND_CHIEU,
  WEEKEND_TOI_MUON,
} from '../../../../../utils/__tests__/registration-fixtures';
import { buildSlotKey } from '../../../../../utils/registration-rows.util';
import {
  addPick,
  buildDesiredSlots,
  buildInitialPicks,
  readPickMinutes,
  removePick,
  setPickHours,
} from '../registration-picks.util';
import {
  buildOverview,
  OVERVIEW_TEMPLATES,
  toOverviewRow,
} from './registration-overview-fixtures';

const fixedRows = buildFixedWeek().map((row) => toOverviewRow(row, 'FIXED'));
const weekendRow = toOverviewRow(
  buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY }),
  'EDITABLE',
);
const nightRow = toOverviewRow(
  buildRow({ template: DEM_THEM, date: '2026-12-01', endTime: '03:00' }),
  'EDITABLE',
);
const takeoverRow = toOverviewRow(
  buildRow({ template: CHIEU, date: '2026-12-02', source: 'TAKEOVER' }),
  'CARRIED',
);

describe('buildInitialPicks', () => {
  it('starts from the saved own picks, with the hours of an extra night', () => {
    const overview = buildOverview({
      myRows: [...fixedRows, weekendRow, nightRow, takeoverRow],
    });

    expect(buildInitialPicks(overview)).toEqual({
      [buildSlotKey(WEEKEND_TOI_MUON.id, SATURDAY)]: {
        templateId: WEEKEND_TOI_MUON.id,
        date: SATURDAY,
        hours: null,
      },
      [buildSlotKey(DEM_THEM.id, '2026-12-01')]: {
        templateId: DEM_THEM.id,
        date: '2026-12-01',
        hours: 3,
      },
    });
  });
});

describe('buildDesiredSlots', () => {
  it('echoes every fixed row and the picks, never a carried row', () => {
    const overview = buildOverview({
      myRows: [...fixedRows, weekendRow, nightRow, takeoverRow],
    });

    expect(buildDesiredSlots(overview, buildInitialPicks(overview))).toEqual([
      ...fixedRows.map((row) => ({
        templateId: CHIEU.id,
        date: row.date,
      })),
      { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
      { templateId: DEM_THEM.id, date: '2026-12-01', hours: 3 },
    ]);
  });

  it('sends a fixed slot once even when it holds two rows', () => {
    const overview = buildOverview({ myRows: [fixedRows[0], fixedRows[0]] });

    expect(buildDesiredSlots(overview, {})).toHaveLength(1);
  });
});

describe('pick changes', () => {
  const key = buildSlotKey(WEEKEND_CHIEU.id, SUNDAY);

  it('adds, resizes and removes a pick without touching the others', () => {
    const start = {
      other: { templateId: 'other', date: SUNDAY, hours: null },
    };
    const added = addPick(start, {
      templateId: WEEKEND_CHIEU.id,
      date: SUNDAY,
      hours: 2,
    });

    expect(Object.keys(added)).toEqual(['other', key]);
    expect(setPickHours(added, key, 4)[key].hours).toBe(4);
    expect(setPickHours(added, 'missing', 4)).toBe(added);
    expect(removePick(added, key)).toEqual(start);
  });
});

describe('readPickMinutes', () => {
  const template = OVERVIEW_TEMPLATES.find(
    (candidate) => candidate.id === WEEKEND_TOI_MUON.id,
  );

  it('uses the picked hours, then the saved row, then the template length', () => {
    const pick = { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY };

    expect(
      readPickMinutes({
        pick: { ...pick, hours: 3 },
        template,
        savedRow: undefined,
      }),
    ).toBe(180);
    expect(
      readPickMinutes({
        pick: { ...pick, hours: null },
        template,
        savedRow: nightRow,
      }),
    ).toBe(180);
    expect(
      readPickMinutes({
        pick: { ...pick, hours: null },
        template,
        savedRow: undefined,
      }),
    ).toBe(240);
  });
});
