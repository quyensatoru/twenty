import { describe, expect, it } from 'vitest';

import { type ShiftRow } from '../../types/shift-row';
import { buildOpenSegments } from '../build-open-segments.util';
import {
  isUnseenLateCancel,
  listScheduleEmptySlots,
  selectLateCancelBanners,
} from '../build-schedule-alerts.util';
import { computeWeekCoverage } from '../compute-week-coverage.util';
import { readScheduleQuery } from '../read-schedule-query.util';
import {
  countAttendanceIncidents,
  findNextShift,
  listHolidaysInRange,
  listNextShifts,
  listNotSubmittedMemberIds,
  listOnDuty,
  summarizeMemberHours,
} from '../summarize-schedule.util';
import {
  buildScheduleRow,
  buildSplitLateSaturday,
  CHIEU,
  DEM,
  FRIDAY,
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

const member = (memberId: string, memberRole = 'CS', isActive = true) => ({
  memberId,
  memberRole,
  isActive,
});

describe('late cancel banners', () => {
  const lateCancel = buildScheduleRow({
    template: WEEKEND_TOI_MUON,
    date: SATURDAY,
    memberId: 'vy',
    status: 'CANCELLED',
    savedAt: ictInstant('2026-11-29', '10:00'),
    cancelledAt: ictInstant(THURSDAY, '13:40'),
    isLateCancel: true,
  });

  it('shows a late cancel until it is seen, and again after a later shrink re-stamps it', () => {
    expect(isUnseenLateCancel(lateCancel)).toBe(true);
    expect(
      isUnseenLateCancel({
        ...lateCancel,
        cancelSeenAt: ictInstant(THURSDAY, '14:00'),
      }),
    ).toBe(false);
    expect(
      isUnseenLateCancel({
        ...lateCancel,
        cancelSeenAt: ictInstant(THURSDAY, '13:00'),
      }),
    ).toBe(true);
  });

  it('never shows a cancel made far ahead (AC-11) or one made through a request', () => {
    expect(isUnseenLateCancel({ ...lateCancel, isLateCancel: false })).toBe(
      false,
    );
    expect(
      isUnseenLateCancel({ ...lateCancel, cancelledViaRequest: true }),
    ).toBe(false);
  });

  it('carries the saved window, what is kept of a shrink, and who dropped it', () => {
    const shrink = buildScheduleRow({
      template: DEM,
      date: FRIDAY,
      memberId: 'linh',
      status: 'UPCOMING',
      endTime: '02:00',
      previousStartTime: '00:00',
      previousEndTime: '04:00',
      cancelledAt: ictInstant(THURSDAY, '14:00'),
      isLateCancel: true,
    });

    expect(selectLateCancelBanners([lateCancel, shrink], NAMES)).toEqual([
      expect.objectContaining({
        shiftId: shrink.id,
        memberName: 'Linh LT1',
        savedStartTime: '00:00',
        savedEndTime: '04:00',
        keptEndTime: '02:00',
      }),
      expect.objectContaining({
        shiftId: lateCancel.id,
        memberName: 'Vy NMK',
        date: SATURDAY,
        savedStartTime: '20:00',
        savedEndTime: '24:00',
        keptEndTime: null,
        savedAt: ictInstant('2026-11-29', '10:00'),
        cancelledAt: ictInstant(THURSDAY, '13:40'),
      }),
    ]);
  });
});

describe('listScheduleEmptySlots', () => {
  const list = (rows: ShiftRow[]) =>
    listScheduleEmptySlots({
      cells: computeWeekCoverage({
        weekStart: WEEK_START,
        templates: TEMPLATES,
        shifts: rows,
        now: NOW,
      }).cells,
      templates: TEMPLATES,
      rows,
      segments: buildOpenSegments({
        rows,
        leaves: [],
        claims: [],
        templates: TEMPLATES,
        settings: { takeoverMinHours: 1, uncoveredDeadlineHours: 0 },
        now: NOW,
      }),
    });
  const read = (slots: ReturnType<typeof list>) =>
    slots.map((slot) => [
      slot.date,
      slot.templateCode,
      `${slot.startTime}–${slot.endTime}`,
      slot.missingCount,
      slot.openShiftId,
      slot.isCancelled,
    ]);
  // Every slot of Fri–Sun held, so each case shows only its own gap.
  const heldElsewhere = (except: string) =>
    [
      buildScheduleRow({ template: DEM, date: FRIDAY }),
      buildScheduleRow({ template: CHIEU, date: FRIDAY }),
      buildScheduleRow({ template: TOI, date: FRIDAY, memberId: 'vy' }),
      buildScheduleRow({ template: TOI, date: FRIDAY, memberId: 'linh' }),
      buildScheduleRow({ template: TOI, date: THURSDAY, memberId: 'vy' }),
      buildScheduleRow({ template: TOI, date: THURSDAY, memberId: 'linh' }),
      buildScheduleRow({ template: WEEKEND_SANG_SOM, date: SATURDAY }),
      buildScheduleRow({ template: WEEKEND_TOI_MUON, date: SATURDAY }),
      buildScheduleRow({ template: WEEKEND_SANG_SOM, date: SUNDAY }),
      buildScheduleRow({ template: WEEKEND_TOI_MUON, date: SUNDAY }),
    ].filter((row) => `${row.shiftTemplateId}|${row.date}` !== except);

  it('offers a seat nobody accounts for whole, and never a started slot', () => {
    expect(
      read(
        list(
          heldElsewhere(`${TOI.id}|${THURSDAY}`).filter(
            (row) => row.shiftTemplateId !== CHIEU.id,
          ),
        ),
      ),
    ).toEqual([
      [THURSDAY, 'TC-TT-T', '19:00–24:00', 2, null, false],
      [FRIDAY, 'TC-TT-C', '14:00–19:00', 1, null, false],
    ]);
  });

  it('offers a dropped registration and an open piece through their rows', () => {
    const rows = [
      ...heldElsewhere(`${WEEKEND_TOI_MUON.id}|${SATURDAY}`).filter(
        (row) =>
          `${row.shiftTemplateId}|${row.date}` !==
          `${WEEKEND_SANG_SOM.id}|${SUNDAY}`,
      ),
      buildScheduleRow({
        id: 'vy-dropped',
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
        memberId: 'vy',
        source: 'SELF',
        status: 'CANCELLED',
        cancelledAt: ictInstant(THURSDAY, '13:40'),
      }),
      buildScheduleRow({
        id: 'xuan-piece',
        template: WEEKEND_SANG_SOM,
        date: SUNDAY,
        memberId: 'xuan',
        source: 'TAKEOVER',
        endTime: '06:00',
        originShiftId: 'sunday-root',
      }),
      buildScheduleRow({
        id: 'sunday-open',
        template: WEEKEND_SANG_SOM,
        date: SUNDAY,
        memberId: null,
        status: 'OPEN',
        startTime: '06:00',
        originShiftId: 'sunday-root',
      }),
    ];

    expect(read(list(rows))).toEqual([
      [SATURDAY, 'TC-CT-TM', '20:00–24:00', 1, 'vy-dropped', true],
      [SUNDAY, 'TC-CT-SS', '06:00–08:00', 1, 'sunday-open', false],
    ]);
  });

  it('case A: offers only the dropped piece of a seat another CS half holds', () => {
    expect(
      read(
        list([
          ...heldElsewhere(`${WEEKEND_TOI_MUON.id}|${SATURDAY}`),
          ...buildSplitLateSaturday('HELD'),
        ]),
      ),
    ).toEqual([[SATURDAY, 'TC-CT-TM', '20:00–22:00', 1, 'vy-root', true]]);
  });

  it('case B: shows the dropped piece next to the open one, never the whole seat', () => {
    expect(
      read(
        list([
          ...heldElsewhere(`${WEEKEND_TOI_MUON.id}|${SATURDAY}`),
          ...buildSplitLateSaturday('OPEN'),
        ]),
      ),
    ).toEqual([
      [SATURDAY, 'TC-CT-TM', '20:00–22:00', 1, 'vy-root', true],
      [SATURDAY, 'TC-CT-TM', '22:00–24:00', 1, 'open-piece', false],
    ]);
  });
});

describe('countAttendanceIncidents', () => {
  it('counts late check-ins, forgotten check-outs and no-shows', () => {
    expect(
      countAttendanceIncidents([
        buildScheduleRow({
          template: CHIEU,
          date: '2026-12-02',
          status: 'COMPLETED',
          checkInLateMinutes: 7,
        }),
        buildScheduleRow({
          template: CHIEU,
          date: THURSDAY,
          status: 'IN_PROGRESS',
          checkInLateMinutes: 11,
        }),
        buildScheduleRow({
          template: TOI,
          date: '2026-12-01',
          status: 'AUTO_CLOSED',
        }),
        buildScheduleRow({
          template: DEM,
          date: '2026-12-01',
          status: 'ABSENT',
        }),
        buildScheduleRow({
          template: TOI,
          date: '2026-12-01',
          status: 'CANCELLED',
          checkInLateMinutes: 30,
        }),
      ]),
    ).toEqual({ total: 4, late: 2, forgotCheckOut: 1, absent: 1 });
  });
});

describe('on duty', () => {
  const checkedIn = buildScheduleRow({
    template: CHIEU,
    date: THURSDAY,
    memberId: 'huong',
    status: 'IN_PROGRESS',
    checkInAt: ictInstant(THURSDAY, '14:11'),
    checkInLateMinutes: 11,
  });
  const notIn = buildScheduleRow({
    template: CHIEU,
    date: THURSDAY,
    memberId: 'xuan',
    source: 'TAKEOVER',
  });
  const next = buildScheduleRow({
    template: TOI,
    date: THURSDAY,
    memberId: 'vy',
  });

  it('lists who is checked in and who is running late on a started segment', () => {
    expect(
      listOnDuty([next, notIn, checkedIn], NOW, NAMES).map((entry) => [
        entry.memberName,
        entry.isCheckedIn,
        entry.lateMinutes,
      ]),
    ).toEqual([
      ['Hương ND', true, 11],
      ['Xuân PNT', false, 20],
    ]);
  });

  it('finds the next shift to start', () => {
    expect(findNextShift([checkedIn, next], NOW, NAMES)).toMatchObject({
      memberName: 'Vy NMK',
      startTime: '19:00',
    });
  });

  it('lists both CS of the next evening slot, not the shifts after it', () => {
    const secondEvening = buildScheduleRow({
      template: TOI,
      date: THURSDAY,
      memberId: 'linh',
      id: 'toi-linh',
    });
    const night = buildScheduleRow({
      template: DEM,
      date: FRIDAY,
      memberId: 'xuan',
    });

    expect(
      listNextShifts([night, checkedIn, secondEvening, next], NOW, NAMES).map(
        (entry) => [entry.memberId, entry.startTime],
      ),
    ).toEqual([
      ['vy', '19:00'],
      ['linh', '19:00'],
    ]);
  });

  it('has no next shift when nothing is ahead', () => {
    expect(listNextShifts([checkedIn], NOW, NAMES)).toEqual([]);
  });
});

describe('summarizeMemberHours', () => {
  it('sums the registered hours against the minimum, OT left out, every CS listed', () => {
    const rows = [
      ...['2026-11-30', '2026-12-01', '2026-12-02', THURSDAY, FRIDAY].map(
        (date) =>
          buildScheduleRow({ template: CHIEU, date, memberId: 'huong' }),
      ),
      buildScheduleRow({
        template: WEEKEND_SANG_SOM,
        date: SATURDAY,
        memberId: 'huong',
      }),
      buildScheduleRow({
        template: OT_TEMPLATE,
        date: SATURDAY,
        memberId: 'huong',
        source: 'OT',
      }),
      buildScheduleRow({
        template: CHIEU,
        date: FRIDAY,
        memberId: 'vy',
        status: 'CANCELLED',
      }),
    ];

    expect(
      summarizeMemberHours({
        members: [member('huong'), member('vy'), member('boss', 'MANAGER')],
        rows,
        memberNameById: NAMES,
      }),
    ).toEqual([
      { memberId: 'huong', memberName: 'Hương ND', minutes: 29 * 60 },
      { memberId: 'vy', memberName: 'Vy NMK', minutes: 0 },
    ]);
  });
});

describe('listNotSubmittedMemberIds', () => {
  it('keeps a CS with fixed shifts who has not submitted (edge 9)', () => {
    expect(
      listNotSubmittedMemberIds({
        members: [
          member('huong'),
          member('xuan'),
          member('linh'),
          member('gone', 'CS', false),
          member('boss', 'MANAGER'),
        ],
        submissions: [
          { weekStart: '2026-12-07', memberId: 'huong' },
          { weekStart: WEEK_START, memberId: 'xuan' },
        ],
        weekStart: '2026-12-07',
      }),
    ).toEqual({ memberIds: ['xuan', 'linh'], memberCount: 3 });
  });
});

describe('listHolidaysInRange', () => {
  it('gives each holiday of the range its multiplier (edge 8)', () => {
    const specialDays = [
      {
        name: '24/11',
        kind: 'SPECIFIC',
        month: null,
        day: null,
        date: '2026-11-24',
        multiplier: 2,
      },
      {
        name: 'Quốc khánh',
        kind: 'YEARLY',
        month: 9,
        day: 2,
        date: null,
        multiplier: 2,
      },
    ];

    expect(
      listHolidaysInRange(
        ['2026-11-23', '2026-11-24', '2026-11-25'],
        specialDays,
      ),
    ).toEqual([{ date: '2026-11-24', name: '24/11', multiplier: 2 }]);
    expect(listHolidaysInRange(['2027-09-02'], specialDays)).toEqual([
      { date: '2027-09-02', name: 'Quốc khánh', multiplier: 2 },
    ]);
  });
});

describe('readScheduleQuery', () => {
  it('defaults to the ICT week of now', () => {
    expect(readScheduleQuery({}, NOW)).toMatchObject({
      ok: true,
      mode: 'WEEK',
      weekStart: WEEK_START,
      fromDate: WEEK_START,
      toDate: SUNDAY,
      weekStarts: [WEEK_START],
    });
  });

  it('refuses a week that does not start on a Monday', () => {
    expect(readScheduleQuery({ weekStart: THURSDAY }, NOW)).toEqual({
      ok: false,
      error: 'weekStart must be a Monday (YYYY-MM-DD).',
    });
  });

  it('reads a month with every week that touches it', () => {
    const query = readScheduleQuery({ month: '2026-12' }, NOW);

    expect(query).toMatchObject({
      ok: true,
      mode: 'MONTH',
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
      weekStarts: [
        '2026-11-30',
        '2026-12-07',
        '2026-12-14',
        '2026-12-21',
        '2026-12-28',
      ],
    });
    expect(query.ok && query.dates).toHaveLength(31);
    expect(readScheduleQuery({ month: '2026-13' }, NOW)).toEqual({
      ok: false,
      error: 'month must be in the form YYYY-MM.',
    });
  });
});
