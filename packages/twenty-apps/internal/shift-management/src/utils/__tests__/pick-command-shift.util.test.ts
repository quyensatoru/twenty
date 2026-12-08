import { describe, expect, it } from 'vitest';

import { type ShiftRow } from '../../types/shift-row';
import { pickCommandShift } from '../pick-command-shift.util';
import { type ShiftCommandAction } from '../parse-shift-command.util';
import { computeShiftInstants } from '../shift-instant.util';
import { mergeShiftSettings } from '../merge-shift-settings.util';
import { buildShift, ictInstant, SHIFT_DATE } from './attendance-fixtures';

const MEMBER_ID = 'member-1';
const NEXT_DATE = '2026-12-09';
const SETTINGS = mergeShiftSettings(null);

const buildRow = ({
  id,
  code,
  date = SHIFT_DATE,
  startTime = '14:00',
  endTime = '19:00',
  ...overrides
}: Partial<ShiftRow> & {
  id: string;
  code: string;
  startTime?: string;
  endTime?: string;
}): ShiftRow =>
  buildShift({
    id,
    templateCode: code,
    date,
    startTime,
    endTime,
    ...computeShiftInstants({ date, startTime, endTime }),
    ...overrides,
  });

const pick = ({
  rows,
  code = 'TC-TT-C',
  action = 'checkin',
  at,
  memberId = MEMBER_ID,
  settings = SETTINGS,
}: {
  rows: ShiftRow[];
  code?: string;
  action?: ShiftCommandAction;
  at: Date;
  memberId?: string;
  settings?: typeof SETTINGS;
}) =>
  pickCommandShift({ rows, memberId, action, code, now: at, settings })?.id ??
  null;

describe('pickCommandShift', () => {
  it("picks the member's row of today whose code matches", () => {
    const rows = [
      buildRow({
        id: 'morning',
        code: 'TC-TT-TR',
        startTime: '09:00',
        endTime: '14:00',
      }),
      buildRow({ id: 'afternoon', code: 'TC-TT-C' }),
    ];

    expect(pick({ rows, at: ictInstant('14:00') })).toBe('afternoon');
  });

  it('compares the code without regard to case', () => {
    const rows = [buildRow({ id: 'afternoon', code: 'TC-TT-C' })];

    expect(pick({ rows, code: 'tc-tt-c', at: ictInstant('14:00') })).toBe(
      'afternoon',
    );
  });

  it('finds nothing for a code none of the rows has (edge 2)', () => {
    const rows = [buildRow({ id: 'afternoon', code: 'TC-TT-C' })];

    expect(pick({ rows, code: 'TC-TT-X', at: ictInstant('14:00') })).toBeNull();
  });

  it('never picks another member row, even when the list holds it', () => {
    const rows = [
      buildRow({ id: 'theirs', code: 'TC-TT-C', memberId: 'member-2' }),
    ];

    expect(pick({ rows, at: ictInstant('14:00') })).toBeNull();
  });

  it.each(['CANCELLED', 'OPEN', 'UNFILLED'])('skips a %s row', (status) => {
    const rows = [buildRow({ id: 'afternoon', code: 'TC-TT-C', status })];

    expect(pick({ rows, at: ictInstant('14:00') })).toBeNull();
  });

  it('ignores a matching row of another day in the middle of the day', () => {
    const rows = [
      buildRow({ id: 'tomorrow', code: 'TC-TT-C', date: NEXT_DATE }),
      buildRow({ id: 'last-week', code: 'TC-TT-C', date: '2026-12-01' }),
    ];

    expect(pick({ rows, at: ictInstant('14:00') })).toBeNull();
  });

  describe('the next day 00:00 row from 23:45', () => {
    const night = buildRow({
      id: 'night',
      code: 'TC-TT-D',
      date: NEXT_DATE,
      startTime: '00:00',
      endTime: '05:00',
    });

    it('is picked at 23:45', () => {
      expect(
        pick({ rows: [night], code: 'TC-TT-D', at: ictInstant('23:45') }),
      ).toBe('night');
    });

    it('is not picked at 23:44', () => {
      expect(
        pick({ rows: [night], code: 'TC-TT-D', at: ictInstant('23:44') }),
      ).toBeNull();
    });

    it('opens by the saved setting', () => {
      expect(
        pick({
          rows: [night],
          code: 'TC-TT-D',
          at: ictInstant('23:30'),
          settings: { ...SETTINGS, checkInOpensBeforeMinutes: 30 },
        }),
      ).toBe('night');
    });

    it('is not offered to a check-out', () => {
      expect(
        pick({
          rows: [night],
          code: 'TC-TT-D',
          action: 'checkout',
          at: ictInstant('23:50'),
        }),
      ).toBeNull();
    });
  });

  describe('a shift that ran past midnight', () => {
    const evening = buildRow({
      id: 'evening',
      code: 'TC-TT-T',
      date: SHIFT_DATE,
      startTime: '19:00',
      endTime: '24:00',
      status: 'IN_PROGRESS',
      checkInAt: ictInstant('19:00').toISOString(),
    });

    it("lets yesterday's in-progress row be checked out after midnight", () => {
      expect(
        pick({
          rows: [evening],
          code: 'TC-TT-T',
          action: 'checkout',
          at: ictInstant('00:03', NEXT_DATE),
        }),
      ).toBe('evening');
    });

    it("does not offer yesterday's row to a check-in", () => {
      expect(
        pick({
          rows: [evening],
          code: 'TC-TT-T',
          action: 'checkin',
          at: ictInstant('00:03', NEXT_DATE),
        }),
      ).toBeNull();
    });

    it("does not offer yesterday's finished row to a check-out", () => {
      const done = { ...evening, status: 'COMPLETED' };

      expect(
        pick({
          rows: [done],
          code: 'TC-TT-T',
          action: 'checkout',
          at: ictInstant('00:03', NEXT_DATE),
        }),
      ).toBeNull();
    });
  });

  describe('two rows of the member share the code', () => {
    // A takeover split leaves one code on several pieces of the same shift.
    const firstPiece = buildRow({
      id: 'first-piece',
      code: 'TC-TT-T',
      startTime: '19:00',
      endTime: '21:00',
    });
    const secondPiece = buildRow({
      id: 'second-piece',
      code: 'TC-TT-T',
      startTime: '22:00',
      endTime: '24:00',
    });
    const rows = [secondPiece, firstPiece];

    it.each([
      ['19:00', 'first-piece'],
      ['20:30', 'first-piece'],
      ['21:50', 'second-piece'],
      ['23:00', 'second-piece'],
    ])('picks the piece whose check-in window is open at %s', (time, id) => {
      expect(pick({ rows, code: 'TC-TT-T', at: ictInstant(time) })).toBe(id);
    });

    it('picks the piece in progress for a check-out', () => {
      const inProgress = [
        {
          ...firstPiece,
          status: 'COMPLETED',
          checkInAt: ictInstant('19:00').toISOString(),
          checkOutAt: ictInstant('21:00').toISOString(),
        },
        {
          ...secondPiece,
          status: 'IN_PROGRESS',
          checkInAt: ictInstant('22:00').toISOString(),
        },
      ];

      expect(
        pick({
          rows: inProgress,
          code: 'TC-TT-T',
          action: 'checkout',
          at: ictInstant('23:30'),
        }),
      ).toBe('second-piece');
    });

    it('falls back to the next unfinished piece when none is open yet', () => {
      expect(pick({ rows, code: 'TC-TT-T', at: ictInstant('21:30') })).toBe(
        'second-piece',
      );
    });

    it('falls back to the latest piece once every window is over', () => {
      const earlyPieces = [
        buildRow({
          id: 'early',
          code: 'TC-TT-T',
          startTime: '06:00',
          endTime: '08:00',
        }),
        buildRow({
          id: 'late',
          code: 'TC-TT-T',
          startTime: '09:00',
          endTime: '11:00',
        }),
      ];

      expect(
        pick({ rows: earlyPieces, code: 'TC-TT-T', at: ictInstant('12:00') }),
      ).toBe('late');
    });

    it("takes tomorrow's 00:00 row over today's finished one from 23:45", () => {
      const sameCode = [
        buildRow({
          id: 'today-night',
          code: 'TC-TT-D',
          startTime: '00:00',
          endTime: '05:00',
          status: 'COMPLETED',
          checkInAt: ictInstant('00:00').toISOString(),
          checkOutAt: ictInstant('05:00').toISOString(),
        }),
        buildRow({
          id: 'tomorrow-night',
          code: 'TC-TT-D',
          date: NEXT_DATE,
          startTime: '00:00',
          endTime: '05:00',
        }),
      ];

      expect(
        pick({ rows: sameCode, code: 'TC-TT-D', at: ictInstant('23:50') }),
      ).toBe('tomorrow-night');
    });
  });

  it('falls back to a row that was already checked in, so the rejection is reported', () => {
    const rows = [
      buildRow({
        id: 'afternoon',
        code: 'TC-TT-C',
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('14:00').toISOString(),
      }),
    ];

    expect(pick({ rows, at: ictInstant('14:05') })).toBe('afternoon');
  });

  it('keeps a legacy row without instants as a candidate for today', () => {
    const rows = [
      buildRow({ id: 'legacy', code: 'TC-TT-C', startsAt: null, endsAt: null }),
    ];

    expect(pick({ rows, at: ictInstant('14:00') })).toBe('legacy');
  });
});
