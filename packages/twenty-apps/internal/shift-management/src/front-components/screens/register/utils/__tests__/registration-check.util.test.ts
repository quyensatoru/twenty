import { describe, expect, it } from 'vitest';

import {
  buildFixedWeek,
  buildRow,
  CHIEU,
  DEM_THEM,
  OT,
  SATURDAY,
  SUNDAY,
  WEEKEND_CHIEU,
  WEEKEND_TOI_MUON,
} from '../../../../../utils/__tests__/registration-fixtures';
import { buildSlotKey } from '../../../../../utils/registration-rows.util';
import {
  buildHoursBreakdown,
  checkRegistration,
  listRegistrationLosses,
} from '../registration-check.util';
import {
  addPick,
  buildInitialPicks,
  removePick,
  setPickHours,
} from '../registration-picks.util';
import {
  AFTER_WEEK_START,
  buildOverview,
  FRIDAY_AFTERNOON,
  OPEN_NOW,
  toOverviewRow,
  toTeamRow,
} from './registration-overview-fixtures';

const fixedRows = buildFixedWeek().map((row) => toOverviewRow(row, 'FIXED'));
const saturdayKey = buildSlotKey(WEEKEND_TOI_MUON.id, SATURDAY);
const sundayKey = buildSlotKey(WEEKEND_CHIEU.id, SUNDAY);
const nightKey = buildSlotKey(DEM_THEM.id, '2026-12-01');

const check = (
  overview: ReturnType<typeof buildOverview>,
  picks = buildInitialPicks(overview),
  now = OPEN_NOW,
) => checkRegistration({ overview, role: 'CS', picks, now });

describe('checkRegistration', () => {
  it('passes a week of 25h fixed plus one weekend shift', () => {
    const overview = buildOverview({ myRows: fixedRows });
    const picks = addPick(buildInitialPicks(overview), {
      templateId: WEEKEND_TOI_MUON.id,
      date: SATURDAY,
      hours: null,
    });

    const { validation, formErrors } = check(overview, picks);

    expect(validation.errors).toEqual([]);
    expect(formErrors).toEqual([]);
    expect(validation.totalMinutes).toBe(29 * 60);
  });

  it('blocks a 28h week with the validator message, kept out of the error list (AC-9)', () => {
    const overview = buildOverview({ myRows: fixedRows });
    const picks = addPick(buildInitialPicks(overview), {
      templateId: DEM_THEM.id,
      date: '2026-12-01',
      hours: 3,
    });

    const { validation, formErrors } = check(overview, picks);

    expect(validation.errors).toContainEqual({
      message: 'Missing {missingHours}h of the {minimumHours}h minimum.',
      values: { missingHours: 1, minimumHours: 29 },
    });
    expect(formErrors).toEqual([]);
  });

  it('leaves none of the three weekly rule messages in the error list', () => {
    const overview = buildOverview();

    const { validation, formErrors } = check(overview, {});

    expect(validation.errors).toHaveLength(3);
    expect(formErrors).toEqual([]);
  });

  it('refuses a slot another member holds, as the save would', () => {
    const held = buildRow({
      template: WEEKEND_TOI_MUON,
      date: SATURDAY,
      memberId: 'member-2',
    });
    const overview = buildOverview({
      myRows: fixedRows,
      teamRows: [toTeamRow(held, 'Bình')],
    });
    const picks = addPick(
      {},
      {
        templateId: WEEKEND_TOI_MUON.id,
        date: SATURDAY,
        hours: null,
      },
    );

    expect(check(overview, picks).formErrors).toEqual([
      {
        message: '{template} on {date} is already taken.',
        values: { template: WEEKEND_TOI_MUON.name, date: '05/12' },
      },
    ]);
  });

  it('echoes the fixed rows, so a CS never touches a locked shift', () => {
    const overview = buildOverview({ myRows: fixedRows });

    expect(check(overview, {}).validation.touchesLockedShift).toBe(false);
  });

  it('in a started week lets a CS drop a saved row but not add one', () => {
    const weekendRow = toOverviewRow(
      buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY }),
      'EDITABLE',
    );
    const overview = buildOverview({
      myRows: [...fixedRows, weekendRow],
      isEditable: false,
    });
    const initial = buildInitialPicks(overview);

    expect(
      check(overview, removePick(initial, saturdayKey), AFTER_WEEK_START)
        .validation.errors,
    ).toEqual([]);
    expect(
      check(
        overview,
        addPick(initial, {
          templateId: WEEKEND_CHIEU.id,
          date: SUNDAY,
          hours: null,
        }),
        AFTER_WEEK_START,
      ).formErrors,
    ).toEqual([{ message: 'Registration for this week is closed.' }]);
  });
});

describe('buildHoursBreakdown', () => {
  it('splits the hours like the summary card and adds up to the validator total', () => {
    const takeover = toOverviewRow(
      buildRow({
        template: CHIEU,
        date: SUNDAY,
        source: 'TAKEOVER',
        endTime: '16:00',
      }),
      'CARRIED',
    );
    const overtime = toOverviewRow(
      buildRow({ template: OT, date: SUNDAY, source: 'OT' }),
      'CARRIED',
    );
    const overview = buildOverview({
      myRows: [...fixedRows, takeover, overtime],
    });
    const picks = addPick(
      addPick({}, { templateId: DEM_THEM.id, date: '2026-12-01', hours: 2 }),
      { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY, hours: null },
    );

    const breakdown = buildHoursBreakdown(overview, picks);

    expect(breakdown).toEqual({
      fixedMinutes: 25 * 60,
      extraNightMinutes: 2 * 60,
      weekendMinutes: 4 * 60,
      otherMinutes: 2 * 60,
    });
    expect(
      breakdown.fixedMinutes +
        breakdown.extraNightMinutes +
        breakdown.weekendMinutes +
        breakdown.otherMinutes,
    ).toBe(check(overview, picks).validation.totalMinutes);
  });
});

describe('listRegistrationLosses', () => {
  const weekendRow = toOverviewRow(
    buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY }),
    'EDITABLE',
  );
  const nightRow = toOverviewRow(
    buildRow({ template: DEM_THEM, date: '2026-12-01', endTime: '04:00' }),
    'EDITABLE',
  );
  const overview = buildOverview({
    myRows: [...fixedRows, weekendRow, nightRow],
  });
  const initial = buildInitialPicks(overview);

  it('reports nothing while the saved week is kept', () => {
    expect(
      listRegistrationLosses({ overview, picks: initial, now: OPEN_NOW }),
    ).toEqual({ droppedWeekend: [], reducedNights: [] });
  });

  it('flags a dropped weekend shift, late only under 48h (AC-10, AC-11)', () => {
    const picks = removePick(initial, saturdayKey);

    expect(
      listRegistrationLosses({ overview, picks, now: OPEN_NOW }).droppedWeekend,
    ).toEqual([{ row: weekendRow, isLateCancel: false }]);
    expect(
      listRegistrationLosses({ overview, picks, now: FRIDAY_AFTERNOON })
        .droppedWeekend,
    ).toEqual([{ row: weekendRow, isLateCancel: true }]);
  });

  it('counts a shortened or dropped extra night, never a grown one', () => {
    expect(
      listRegistrationLosses({
        overview,
        picks: setPickHours(initial, nightKey, 2),
        now: OPEN_NOW,
      }).reducedNights,
    ).toEqual([{ row: nightRow, isLateCancel: false }]);
    expect(
      listRegistrationLosses({
        overview,
        picks: removePick(initial, nightKey),
        now: OPEN_NOW,
      }).reducedNights,
    ).toHaveLength(1);
    expect(
      listRegistrationLosses({
        overview: buildOverview({
          myRows: [
            toOverviewRow(
              buildRow({
                template: DEM_THEM,
                date: '2026-12-01',
                endTime: '02:00',
              }),
              'EDITABLE',
            ),
          ],
        }),
        picks: {
          [nightKey]: { templateId: DEM_THEM.id, date: '2026-12-01', hours: 4 },
        },
        now: OPEN_NOW,
      }).reducedNights,
    ).toEqual([]);
  });

  it('ignores a weekend slot the member only picked in this form', () => {
    expect(
      listRegistrationLosses({
        overview,
        picks: removePick(
          addPick(initial, {
            templateId: WEEKEND_CHIEU.id,
            date: SUNDAY,
            hours: null,
          }),
          sundayKey,
        ),
        now: OPEN_NOW,
      }).droppedWeekend,
    ).toEqual([]);
  });
});
