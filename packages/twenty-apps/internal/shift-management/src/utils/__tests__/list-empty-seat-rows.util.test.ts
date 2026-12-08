import { describe, expect, it } from 'vitest';

import {
  buildEmptySeatDraft,
  buildEmptySeatId,
  listEmptySeatRows,
  parseEmptySeatId,
} from '../list-empty-seat-rows.util';
import {
  buildScheduleRow,
  CHIEU,
  DEM_THEM,
  FRIDAY,
  NOW,
  SATURDAY,
  SUNDAY,
  THURSDAY,
  TOI,
  WEEK_START,
  WEEKEND_SANG_SOM,
  WEEKEND_TOI_MUON,
} from './schedule-fixtures';

const seatIdsOf = (rows: { id: string }[]) => rows.map((row) => row.id);

describe('listEmptySeatRows', () => {
  it('offers every upcoming required seat no row accounts for', () => {
    const rows = [
      buildScheduleRow({ template: TOI, date: FRIDAY, memberId: 'huong' }),
      buildScheduleRow({
        template: WEEKEND_SANG_SOM,
        date: SATURDAY,
        memberId: 'vy',
      }),
    ];

    const seats = listEmptySeatRows({
      weekStart: WEEK_START,
      templates: [TOI, WEEKEND_SANG_SOM, DEM_THEM],
      rows,
      holidays: [],
      now: NOW,
    });

    expect(seatIdsOf(seats)).toEqual([
      buildEmptySeatId({
        shiftTemplateId: TOI.id,
        date: THURSDAY,
        seatIndex: 0,
      }),
      buildEmptySeatId({
        shiftTemplateId: TOI.id,
        date: THURSDAY,
        seatIndex: 1,
      }),
      buildEmptySeatId({ shiftTemplateId: TOI.id, date: FRIDAY, seatIndex: 0 }),
      buildEmptySeatId({
        shiftTemplateId: WEEKEND_SANG_SOM.id,
        date: SUNDAY,
        seatIndex: 0,
      }),
    ]);
    expect(seats[0]).toMatchObject({
      status: 'OPEN',
      memberId: null,
      source: 'TAKEOVER',
      originShiftId: null,
      startTime: '19:00',
      endTime: '24:00',
      startsAt: '2026-12-03T12:00:00.000Z',
    });
  });

  it('skips a seat that has started', () => {
    const seats = listEmptySeatRows({
      weekStart: WEEK_START,
      templates: [CHIEU],
      rows: [],
      holidays: [],
      now: NOW,
    });

    expect(seats.map((seat) => seat.date)).toEqual([FRIDAY]);
  });

  it('counts an open or unfilled row as the seat it is', () => {
    const seats = listEmptySeatRows({
      weekStart: WEEK_START,
      templates: [WEEKEND_TOI_MUON],
      rows: [
        buildScheduleRow({
          template: WEEKEND_TOI_MUON,
          date: SATURDAY,
          memberId: null,
          status: 'UNFILLED',
        }),
      ],
      holidays: [],
      now: NOW,
    });

    expect(seats.map((seat) => seat.date)).toEqual([SUNDAY]);
  });

  it('numbers the seats still missing from 0, past the ones a claim opened', () => {
    const opened = buildScheduleRow({
      template: TOI,
      date: FRIDAY,
      memberId: null,
      status: 'OPEN',
      source: 'TAKEOVER',
    });

    const seats = listEmptySeatRows({
      weekStart: WEEK_START,
      templates: [TOI],
      rows: [opened],
      holidays: [],
      now: NOW,
    }).filter((seat) => seat.date === FRIDAY);

    expect(seatIdsOf(seats)).toEqual([
      buildEmptySeatId({ shiftTemplateId: TOI.id, date: FRIDAY, seatIndex: 0 }),
    ]);
  });

  it('stamps the holiday rate on the seat', () => {
    const [seat] = listEmptySeatRows({
      weekStart: WEEK_START,
      templates: [WEEKEND_TOI_MUON],
      rows: [],
      holidays: [
        {
          kind: 'SPECIFIC',
          month: null,
          day: null,
          date: SATURDAY,
          multiplier: 3,
        },
      ],
      now: NOW,
    });

    expect(seat.rateMultiplier).toBe(3);
  });
});

describe('parseEmptySeatId', () => {
  it('reads back the seat an id names', () => {
    const seat = { shiftTemplateId: TOI.id, date: FRIDAY, seatIndex: 2 };

    expect(parseEmptySeatId(buildEmptySeatId(seat))).toEqual(seat);
  });

  it('refuses a shift id or a malformed seat id', () => {
    expect(parseEmptySeatId('0b5a3c1e-0000-4000-8000-000000000000')).toBe(null);
    expect(parseEmptySeatId('empty-seat|tpl-toi|2026-12-04')).toBe(null);
    expect(parseEmptySeatId('empty-seat|tpl-toi|2026-12-04|-1')).toBe(null);
  });
});

describe('buildEmptySeatDraft', () => {
  it('writes an open row under the key it is given', () => {
    const [seat] = listEmptySeatRows({
      weekStart: WEEK_START,
      templates: [WEEKEND_TOI_MUON],
      rows: [],
      holidays: [],
      now: NOW,
    });

    expect(buildEmptySeatDraft(seat, NOW, 'seat-key')).toMatchObject({
      memberId: null,
      shiftTemplateId: WEEKEND_TOI_MUON.id,
      status: 'OPEN',
      source: 'TAKEOVER',
      savedAt: NOW.toISOString(),
      generationKey: 'seat-key',
    });
  });
});
