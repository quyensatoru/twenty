import { describe, expect, it } from 'vitest';

import { buildRequestFormOptions } from '../build-request-form-options.util';
import { buildSegmentRow, REQUEST_NOW, THURSDAY } from './request-fixtures';

const CALLER = 'member-1';
const NAMES = new Map<string, string | null>([
  [CALLER, 'Hương ND'],
  ['member-2', 'Vy VTK'],
]);
const SETTINGS = { minWeeklyHours: 29, uncoveredDeadlineHours: 2 };

const own = (id: string, date: string, overrides = {}) =>
  buildSegmentRow({ id, date, memberId: CALLER, ...overrides });

// Wednesday 09/12 10:00: Monday and Tuesday are behind, Thursday ahead.
const ROWS = [
  own('monday', '2026-12-07', { status: 'COMPLETED' }),
  own('tuesday', '2026-12-08', { status: 'AUTO_CLOSED' }),
  own('thursday', THURSDAY),
  own('friday', '2026-12-11'),
  own('saturday-ot', '2026-12-12', { source: 'OT' }),
  own('next-monday', '2026-12-14'),
  own('cancelled-friday', '2026-12-11', {
    status: 'CANCELLED',
    startTime: '09:00',
    endTime: '14:00',
  }),
  buildSegmentRow({
    id: 'team-thursday',
    memberId: 'member-2',
    startTime: '14:00',
    endTime: '19:00',
  }),
  buildSegmentRow({
    id: 'team-cancelled',
    memberId: 'member-2',
    status: 'CANCELLED',
  }),
  buildSegmentRow({ id: 'open-piece', memberId: null, status: 'OPEN' }),
];

const build = () =>
  buildRequestFormOptions({
    rows: ROWS,
    callerId: CALLER,
    now: REQUEST_NOW,
    pastFromDate: '2026-11-25',
    memberNameById: NAMES,
    settings: SETTINGS,
  });

describe('buildRequestFormOptions', () => {
  it("offers a leave only on the caller's own upcoming shifts, in order", () => {
    expect(build().upcomingShifts.map((shift) => shift.id)).toEqual([
      'thursday',
      'friday',
      'saturday-ot',
      'next-monday',
    ]);
  });

  it('counts the hours the week keeps once the shift is given up, OT left out (spec 6.1)', () => {
    const byId = new Map(
      build().upcomingShifts.map((shift) => [
        shift.id,
        shift.weekMinutesAfterLeave,
      ]),
    );

    // Monday + Tuesday + Friday stay: 15h, under the 29h minimum.
    expect(byId.get('thursday')).toBe(900);
    // An OT shift never counted, so giving it up keeps all four: 20h.
    expect(byId.get('saturday-ot')).toBe(1200);
    // Next week only has this one shift.
    expect(byId.get('next-monday')).toBe(0);
  });

  it('offers a leave on a started shift nobody checked in to, apart from the upcoming ones', () => {
    const options = buildRequestFormOptions({
      rows: [
        ...ROWS,
        own('late-wednesday', '2026-12-09', {
          startTime: '09:00',
          endTime: '14:00',
        }),
        own('checked-in-wednesday', '2026-12-09', {
          startTime: '08:00',
          endTime: '12:00',
          status: 'IN_PROGRESS',
          checkInAt: '2026-12-09T01:00:00.000Z',
        }),
      ],
      callerId: CALLER,
      now: REQUEST_NOW,
      pastFromDate: '2026-11-25',
      memberNameById: NAMES,
      settings: SETTINGS,
    });

    expect(options.lateShifts.map((shift) => shift.id)).toEqual([
      'late-wednesday',
    ]);
    expect(options.upcomingShifts.map((shift) => shift.id)).not.toContain(
      'late-wednesday',
    );
  });

  it('lists the settled past shifts a fix can be about, newest first', () => {
    expect(build().pastShifts.map((shift) => shift.id)).toEqual([
      'tuesday',
      'monday',
    ]);
  });

  it("lists other members' upcoming shifts for a swap, with their names", () => {
    expect(
      build().teamShifts.map((shift) => [shift.id, shift.memberName]),
    ).toEqual([['team-thursday', 'Vy VTK']]);
  });

  it('carries the minimum in minutes and the cover deadline', () => {
    expect(build()).toMatchObject({
      minWeeklyMinutes: 1740,
      uncoveredDeadlineHours: 2,
    });
  });
});
