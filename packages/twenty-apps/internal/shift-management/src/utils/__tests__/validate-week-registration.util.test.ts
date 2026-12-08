import { describe, expect, it } from 'vitest';

import viCatalog from '../../../locales/vi-VN.json';
import { type DesiredSlot } from '../../types/desired-slot';
import { type RegistrationError } from '../../types/registration-error';
import { type RegistrationShiftRow } from '../../types/registration-shift-row';
import { type ShiftRole } from '../resolve-shift-role.util';
import { getRegistrationDeadline } from '../shift-week-window.util';
import { validateWeekRegistration } from '../validate-week-registration.util';
import {
  ALL_TEMPLATES,
  buildFixedWeek,
  buildRow,
  CHIEU,
  DEM,
  DEM_THEM,
  OT,
  SANG_SOM,
  SATURDAY,
  SETTINGS,
  SUNDAY,
  toDesired,
  WEEK_START,
  WEEKDAY_DATES,
  WEEKEND_CHIEU,
  WEEKEND_SANG,
  WEEKEND_TOI,
  WEEKEND_TOI_MUON,
} from './registration-fixtures';

const DEADLINE = getRegistrationDeadline(WEEK_START, '23:59');
const BEFORE_DEADLINE = new Date('2026-11-25T03:00:00Z');

const validate = ({
  memberId = 'member-1',
  role = 'CS',
  currentRows,
  desired,
  now = BEFORE_DEADLINE,
}: {
  memberId?: string;
  role?: ShiftRole;
  currentRows: RegistrationShiftRow[];
  desired: DesiredSlot[];
  now?: Date;
}) =>
  validateWeekRegistration({
    member: { memberId },
    role,
    weekStart: WEEK_START,
    templates: ALL_TEMPLATES,
    currentRows,
    desired,
    settings: SETTINGS,
    now,
    deadline: DEADLINE,
  });

const renderWithCatalog = (
  catalog: Record<string, unknown>,
  { message, values = {} }: RegistrationError,
): string => {
  const entry = catalog[message];

  return (typeof entry === 'string' ? entry : message).replace(
    /\{(\w+)\}/g,
    (_match, name: string) => String(values[name]),
  );
};

const messagesOf = (errors: RegistrationError[]): string[] =>
  errors.map((error) => error.message);

describe('validateWeekRegistration', () => {
  describe('a valid week', () => {
    it('accepts five fixed Chiều and one weekend shift: exactly 29h', () => {
      const fixedRows = buildFixedWeek();
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });

      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: toDesired([...fixedRows, weekendRow]),
      });

      expect(result.errors).toEqual([]);
      expect(result.totalMinutes).toBe(29 * 60);
      expect(result.missingMinutes).toBe(0);
      expect(result.rules).toEqual({
        minHours: { ok: true, actualMinutes: 1740, minimumMinutes: 1740 },
        weekdayShifts: { ok: true, actual: 5, minimum: 5 },
        weekendShifts: { ok: true, actual: 1, minimum: 1, maximum: 3 },
      });
      expect(result.touchesLockedShift).toBe(false);
    });

    it('counts a new weekend pick from the template window', () => {
      const fixedRows = buildFixedWeek();

      const result = validate({
        currentRows: fixedRows,
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
      });

      expect(result.errors).toEqual([]);
      expect(result.totalMinutes).toBe(29 * 60);
    });
  });

  describe('minimum hours (AC-9)', () => {
    const buildWeekOf28Hours = () => {
      // Four Chiều (20h) and a Sáng sớm (4h) on Friday, plus 4h on Saturday.
      const fixedRows = [
        ...WEEKDAY_DATES.slice(0, 4).map((date) =>
          buildRow({ template: CHIEU, date, source: 'FIXED' }),
        ),
        buildRow({
          template: SANG_SOM,
          date: WEEKDAY_DATES[4],
          source: 'FIXED',
        }),
      ];

      return [
        ...fixedRows,
        buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY }),
      ];
    };

    it('reports 1h missing out of 29h with a translatable message', () => {
      const rows = buildWeekOf28Hours();

      const result = validate({ currentRows: rows, desired: toDesired(rows) });

      expect(result.totalMinutes).toBe(28 * 60);
      expect(result.missingMinutes).toBe(60);
      expect(result.rules.minHours.ok).toBe(false);
      expect(result.errors).toEqual([
        {
          message: 'Missing {missingHours}h of the {minimumHours}h minimum.',
          values: { missingHours: 1, minimumHours: 29 },
        },
      ]);
      expect(renderWithCatalog(viCatalog, result.errors[0])).toBe(
        'Thiếu 1h so với tối thiểu 29h',
      );
    });

    it('rounds a half-hour gap to two decimals', () => {
      const rows = buildWeekOf28Hours();
      const halfHourShort = rows.map((row, index) =>
        index === 0 ? { ...row, endsAt: '2026-11-30T11:30:00.000Z' } : row,
      );

      const result = validate({
        currentRows: halfHourShort,
        desired: toDesired(halfHourShort),
      });

      expect(result.errors[0].values).toEqual({
        missingHours: 1.5,
        minimumHours: 29,
      });
    });
  });

  describe('fixed rows (AC-7)', () => {
    it('flags a CS who leaves a fixed row out as a locked change', () => {
      const fixedRows = buildFixedWeek();
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });
      const withoutTuesday = toDesired([...fixedRows, weekendRow]).filter(
        (slot) => slot.date !== WEEKDAY_DATES[1],
      );

      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: withoutTuesday,
      });

      expect(result.touchesLockedShift).toBe(true);
      expect(messagesOf(result.errors)).toContain(
        'Fixed shifts cannot be changed. Send a leave request instead.',
      );
      expect(result.totalMinutes).toBe(29 * 60);
    });

    it('flags a CS who sends hours for a fixed row', () => {
      const fixedRows = buildFixedWeek();
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });
      const desired = toDesired([...fixedRows, weekendRow]).map(
        (slot, index) => (index === 0 ? { ...slot, hours: 3 } : slot),
      );

      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired,
      });

      expect(result.touchesLockedShift).toBe(true);
    });

    it('refuses a weekday template that is neither fixed on the member nor an extra', () => {
      const fixedRows = buildFixedWeek();

      const result = validate({
        currentRows: fixedRows,
        desired: [
          ...toDesired(fixedRows),
          { templateId: SANG_SOM.id, date: WEEKDAY_DATES[0] },
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
      });

      expect(result.touchesLockedShift).toBe(false);
      expect(result.errors).toContainEqual({
        message: '{template} on {date} cannot be registered.',
        values: { template: 'Sáng sớm', date: '30/11' },
      });
    });

    it('lets a manager drop a fixed row of someone else', () => {
      const fixedRows = buildFixedWeek();
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });
      const withoutTuesday = toDesired([...fixedRows, weekendRow]).filter(
        (slot) => slot.date !== WEEKDAY_DATES[1],
      );

      const result = validate({
        role: 'MANAGER',
        currentRows: [...fixedRows, weekendRow],
        desired: withoutTuesday,
      });

      expect(result.touchesLockedShift).toBe(false);
      expect(result.totalMinutes).toBe(24 * 60);
      expect(messagesOf(result.errors)).not.toContain(
        'Fixed shifts cannot be changed. Send a leave request instead.',
      );
    });
  });

  describe('the extra night (AC-6)', () => {
    const fixedRows = buildFixedWeek();
    const weekendRow = buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY });
    const baseDesired = toDesired([...fixedRows, weekendRow]);

    it.each([2, 3, 4])('accepts %ih and counts it', (hours) => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: [
          ...baseDesired,
          { templateId: DEM_THEM.id, date: WEEKDAY_DATES[0], hours },
        ],
      });

      expect(result.errors).toEqual([]);
      expect(result.totalMinutes).toBe(29 * 60 + hours * 60);
    });

    it.each([1, 5, 2.5])('rejects %ih', (hours) => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: [
          ...baseDesired,
          { templateId: DEM_THEM.id, date: WEEKDAY_DATES[0], hours },
        ],
      });

      expect(result.errors).toEqual([
        {
          message:
            'Hours for {template} on {date} must be a whole number from {minimumHours} to {maximumHours}.',
          values: {
            template: 'Đêm (thêm)',
            date: '30/11',
            minimumHours: 2,
            maximumHours: 4,
          },
        },
      ]);
    });

    it('rejects an extra night without hours', () => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: [
          ...baseDesired,
          { templateId: DEM_THEM.id, date: WEEKDAY_DATES[0] },
        ],
      });

      expect(messagesOf(result.errors)).toEqual([
        'Hours for {template} on {date} must be a whole number from {minimumHours} to {maximumHours}.',
      ]);
    });

    it('rejects a member outside the allowed list, but not a manager acting for them', () => {
      const memberRows = [
        ...buildFixedWeek('member-2'),
        buildRow({
          template: WEEKEND_TOI_MUON,
          date: SATURDAY,
          memberId: 'member-2',
        }),
      ];
      const desired = [
        ...toDesired(memberRows),
        { templateId: DEM_THEM.id, date: WEEKDAY_DATES[0], hours: 3 },
      ];

      const asCs = validate({
        memberId: 'member-2',
        currentRows: memberRows,
        desired,
      });
      const asManager = validate({
        memberId: 'member-2',
        role: 'MANAGER',
        currentRows: memberRows,
        desired,
      });

      expect(asCs.errors).toEqual([
        {
          message: 'You cannot register {template} on {date}.',
          values: { template: 'Đêm (thêm)', date: '30/11' },
        },
      ]);
      expect(asManager.errors).toEqual([]);
    });

    it('treats an empty allowed list as everyone', () => {
      const memberRows = [
        ...buildFixedWeek('member-2'),
        buildRow({
          template: WEEKEND_TOI_MUON,
          date: SATURDAY,
          memberId: 'member-2',
        }),
      ];
      const openNight = { ...DEM_THEM, allowedMemberIds: null };

      const result = validateWeekRegistration({
        member: { memberId: 'member-2' },
        role: 'CS',
        weekStart: WEEK_START,
        templates: [...ALL_TEMPLATES.filter((t) => t !== DEM_THEM), openNight],
        currentRows: memberRows,
        desired: [
          ...toDesired(memberRows),
          { templateId: DEM_THEM.id, date: WEEKDAY_DATES[0], hours: 3 },
        ],
        settings: SETTINGS,
        now: BEFORE_DEADLINE,
        deadline: DEADLINE,
      });

      expect(result.errors).toEqual([]);
    });

    it('shortening a saved extra night changes the hours; keeping it keeps them', () => {
      const savedNight = buildRow({
        template: DEM_THEM,
        date: WEEKDAY_DATES[0],
        endTime: '04:00',
      });
      const currentRows = [...fixedRows, weekendRow, savedNight];
      const base = toDesired([...fixedRows, weekendRow]);

      const kept = validate({
        currentRows,
        desired: [...base, { templateId: DEM_THEM.id, date: savedNight.date }],
      });
      const shortened = validate({
        currentRows,
        desired: [
          ...base,
          { templateId: DEM_THEM.id, date: savedNight.date, hours: 2 },
        ],
      });

      expect(kept.totalMinutes).toBe((29 + 4) * 60);
      expect(shortened.totalMinutes).toBe((29 + 2) * 60);
      expect(shortened.errors).toEqual([]);
    });

    it('refuses to grow a shortened night back over hours someone took over', () => {
      const shortenedNight = buildRow({
        template: DEM_THEM,
        date: WEEKDAY_DATES[0],
        endTime: '02:00',
      });
      const takeover = {
        ...buildRow({
          template: DEM_THEM,
          date: WEEKDAY_DATES[0],
          memberId: 'member-2',
          source: 'TAKEOVER',
          endTime: '04:00',
        }),
        startTime: '02:00',
        startsAt: shortenedNight.endsAt,
        originShiftId: shortenedNight.id,
      };
      const growTo = (hours: number, rows: RegistrationShiftRow[]) =>
        validate({
          currentRows: [...fixedRows, weekendRow, shortenedNight, ...rows],
          desired: [
            ...baseDesired,
            { templateId: DEM_THEM.id, date: shortenedNight.date, hours },
          ],
        });

      expect(messagesOf(growTo(3, [takeover]).errors)).toEqual([
        'Someone has taken over hours of {template} on {date}; it cannot grow back over them.',
      ]);
      expect(growTo(3, [{ ...takeover, originShiftId: null }]).errors).toEqual(
        [],
      );
      expect(growTo(3, [{ ...takeover, status: 'CANCELLED' }]).errors).toEqual(
        [],
      );
    });

    it('refuses to resize a takeover piece, sibling pieces or not', () => {
      const original = buildRow({
        template: DEM_THEM,
        date: WEEKDAY_DATES[0],
        memberId: 'member-3',
        status: 'CANCELLED',
        endTime: '04:00',
      });
      const ownPiece = {
        ...buildRow({
          template: DEM_THEM,
          date: WEEKDAY_DATES[0],
          source: 'TAKEOVER',
          endTime: '02:00',
        }),
        originShiftId: original.id,
      };
      const siblingPiece = {
        ...buildRow({
          template: DEM_THEM,
          date: WEEKDAY_DATES[0],
          memberId: 'member-2',
          source: 'TAKEOVER',
          endTime: '04:00',
        }),
        startTime: '02:00',
        startsAt: ownPiece.endsAt,
        originShiftId: original.id,
      };

      const result = validate({
        currentRows: [
          ...fixedRows,
          weekendRow,
          original,
          ownPiece,
          siblingPiece,
        ],
        desired: [
          ...baseDesired,
          { templateId: DEM_THEM.id, date: ownPiece.date, hours: 3 },
        ],
      });

      expect(messagesOf(result.errors)).toEqual([
        '{template} on {date} was taken over from someone; it can only be dropped, not resized.',
      ]);

      const alone = validate({
        currentRows: [...fixedRows, weekendRow, original, ownPiece],
        desired: [
          ...baseDesired,
          { templateId: DEM_THEM.id, date: ownPiece.date, hours: 4 },
        ],
      });

      expect(messagesOf(alone.errors)).toEqual([
        '{template} on {date} was taken over from someone; it can only be dropped, not resized.',
      ]);
    });

    it('lets a takeover piece be dropped', () => {
      const original = buildRow({
        template: DEM_THEM,
        date: WEEKDAY_DATES[0],
        memberId: 'member-3',
        status: 'CANCELLED',
        endTime: '04:00',
      });
      const ownPiece = {
        ...buildRow({
          template: DEM_THEM,
          date: WEEKDAY_DATES[0],
          source: 'TAKEOVER',
          endTime: '02:00',
        }),
        originShiftId: original.id,
      };

      const result = validate({
        currentRows: [...fixedRows, weekendRow, original, ownPiece],
        desired: baseDesired,
      });

      expect(result.errors).toEqual([]);
    });
  });

  describe('weekend shifts', () => {
    const fixedRows = buildFixedWeek();
    const weekendPicks = (...picks: [typeof WEEKEND_CHIEU, string][]) =>
      picks.map(([template, date]) => ({ templateId: template.id, date }));

    it('fails the weekend rule with 4 shifts', () => {
      const result = validate({
        currentRows: fixedRows,
        desired: [
          ...toDesired(fixedRows),
          ...weekendPicks(
            [WEEKEND_SANG, SATURDAY],
            [WEEKEND_CHIEU, SATURDAY],
            [WEEKEND_TOI, SATURDAY],
            [WEEKEND_TOI_MUON, SATURDAY],
          ),
        ],
      });

      expect(result.rules.weekendShifts).toEqual({
        ok: false,
        actual: 4,
        minimum: 1,
        maximum: 3,
      });
      expect(result.errors).toEqual([
        {
          message:
            'Need {minimum} to {maximum} weekend shifts, you have {actual}.',
          values: { minimum: 1, maximum: 3, actual: 4 },
        },
      ]);
    });

    it('fails the weekend rule with 0 shifts', () => {
      const result = validate({
        currentRows: fixedRows,
        desired: toDesired(fixedRows),
      });

      expect(result.rules.weekendShifts.ok).toBe(false);
      expect(result.rules.weekendShifts.actual).toBe(0);
      expect(messagesOf(result.errors)).toContain(
        'Need {minimum} to {maximum} weekend shifts, you have {actual}.',
      );
    });

    it('accepts 3 shifts across Saturday and Sunday', () => {
      const result = validate({
        currentRows: fixedRows,
        desired: [
          ...toDesired(fixedRows),
          ...weekendPicks(
            [WEEKEND_SANG, SATURDAY],
            [WEEKEND_CHIEU, SATURDAY],
            [WEEKEND_TOI, SUNDAY],
          ),
        ],
      });

      expect(result.rules.weekendShifts.ok).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('fails the weekday rule when fewer than 5 weekday shifts remain', () => {
      const fourFixed = fixedRows.slice(0, 4);

      const result = validate({
        currentRows: fourFixed,
        desired: [
          ...toDesired(fourFixed),
          ...weekendPicks([WEEKEND_SANG, SATURDAY], [WEEKEND_CHIEU, SATURDAY]),
        ],
      });

      expect(result.rules.weekdayShifts).toEqual({
        ok: false,
        actual: 4,
        minimum: 5,
      });
      expect(result.errors).toContainEqual({
        message: 'Need at least {minimum} weekday shifts, you have {actual}.',
        values: { minimum: 5, actual: 4 },
      });
    });

    it('refuses a weekend template on a weekday and a weekday date outside the week', () => {
      const result = validate({
        currentRows: fixedRows,
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: WEEKDAY_DATES[0] },
          { templateId: WEEKEND_TOI.id, date: '2026-12-12' },
          { templateId: WEEKEND_SANG.id, date: SATURDAY },
        ],
      });

      expect(result.errors).toContainEqual({
        message: '{template} is not offered on {date}.',
        values: { template: 'Tối muộn', date: '30/11' },
      });
      expect(result.errors).toContainEqual({
        message: '{date} is not in the selected week.',
        values: { date: '12/12' },
      });
    });

    it('refuses hours on a weekend template', () => {
      const result = validate({
        currentRows: fixedRows,
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_SANG.id, date: SATURDAY, hours: 2 },
        ],
      });

      expect(result.errors).toContainEqual({
        message: '{template} on {date} has a fixed length.',
        values: { template: 'Sáng cuối tuần', date: '05/12' },
      });
    });
  });

  describe('taken slots', () => {
    it('refuses a seat left unfilled or open: it is taken through Requests', () => {
      const fixedRows = buildFixedWeek();
      const unfilled = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
        memberId: null,
        status: 'UNFILLED',
      });

      const result = validate({
        currentRows: [...fixedRows, unfilled],
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
      });

      expect(messagesOf(result.errors)).toContain(
        '{template} on {date} is already taken.',
      );
    });

    it('reads the seats from the given count when the caller has one', () => {
      const fixedRows = buildFixedWeek();

      const result = validateWeekRegistration({
        member: { memberId: 'member-1' },
        role: 'CS',
        weekStart: WEEK_START,
        templates: ALL_TEMPLATES,
        currentRows: fixedRows,
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
        settings: SETTINGS,
        now: BEFORE_DEADLINE,
        deadline: DEADLINE,
        takenSeatsBySlot: { [`${WEEKEND_TOI_MUON.id}|${SATURDAY}`]: 1 },
      });

      expect(messagesOf(result.errors)).toContain(
        '{template} on {date} is already taken.',
      );
    });

    it('refuses a slot another member already holds', () => {
      const fixedRows = buildFixedWeek();
      const others = [
        buildRow({
          template: WEEKEND_TOI_MUON,
          date: SATURDAY,
          memberId: 'member-2',
        }),
      ];

      const result = validate({
        currentRows: [...fixedRows, ...others],
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
      });

      expect(result.errors).toContainEqual({
        message: '{template} on {date} is already taken.',
        values: { template: 'Tối muộn', date: '05/12' },
      });
    });

    it('ignores a row of another member cancelled through a request', () => {
      const fixedRows = buildFixedWeek();
      const cancelled = {
        ...buildRow({
          template: WEEKEND_TOI_MUON,
          date: SATURDAY,
          memberId: 'member-2',
          status: 'CANCELLED',
        }),
        cancelledViaRequest: true,
      };

      const result = validate({
        currentRows: [...fixedRows, cancelled],
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
      });

      expect(result.errors).toEqual([]);
    });

    it('counts a seat another member dropped in registration until it is taken through Requests', () => {
      const fixedRows = buildFixedWeek();
      const dropped = {
        ...buildRow({
          template: WEEKEND_TOI_MUON,
          date: SATURDAY,
          memberId: 'member-2',
          status: 'CANCELLED',
        }),
        cancelledAt: '2026-11-25T01:00:00.000Z',
      };

      const result = validate({
        currentRows: [...fixedRows, dropped],
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
      });

      expect(messagesOf(result.errors)).toContain(
        '{template} on {date} is already taken.',
      );
    });

    it('does not count the member own row against the slot', () => {
      const fixedRows = buildFixedWeek();
      const own = buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY });

      const result = validate({
        currentRows: [...fixedRows, own],
        desired: toDesired([...fixedRows, own]),
      });

      expect(result.errors).toEqual([]);
    });
  });

  describe('the deadline', () => {
    const fixedRows = buildFixedWeek();
    const weekendRow = buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY });
    const currentRows = [...fixedRows, weekendRow];
    const desired = toDesired(currentRows);
    // 00:00:30 Monday ICT, thirty seconds into the registered week.
    const afterDeadline = new Date('2026-11-29T17:00:30Z');

    it('refuses a CS save after the Sunday deadline', () => {
      const result = validate({ currentRows, desired, now: afterDeadline });

      expect(result.errors).toEqual([
        { message: 'Registration for this week is closed.' },
      ]);
    });

    it('still accepts a save at the deadline minute itself', () => {
      expect(validate({ currentRows, desired, now: DEADLINE }).errors).toEqual(
        [],
      );
    });

    it('lets a manager save for someone else after the deadline', () => {
      const result = validate({
        role: 'MANAGER',
        currentRows,
        desired,
        now: afterDeadline,
      });

      expect(result.errors).toEqual([]);
    });
  });

  describe('after the deadline, giving hours back', () => {
    const fixedRows = buildFixedWeek();
    const weekendRow = buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY });
    const savedNight = buildRow({
      template: DEM_THEM,
      date: WEEKDAY_DATES[3],
      endTime: '04:00',
    });
    // Friday 04/12 14:00 ICT, 30h before the Saturday 20:00 shift.
    const midWeek = new Date('2026-12-04T07:00:00Z');
    // Tuesday 01/12 14:00 ICT, before the Thursday night starts.
    const earlyWeek = new Date('2026-12-01T07:00:00Z');
    const isClosedError = (error: RegistrationError): boolean =>
      error.message === 'Registration for this week is closed.';

    it('lets a CS remove a weekend row although the week drops under the minimum', () => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: toDesired(fixedRows),
        now: midWeek,
      });

      expect(result.errors).toEqual([]);
      expect(result.touchesLockedShift).toBe(false);
      expect(result.totalMinutes).toBe(25 * 60);
      expect(result.rules.minHours.ok).toBe(false);
      expect(result.rules.weekendShifts.ok).toBe(false);
    });

    it('lets a CS remove a row that drops the week to 20h', () => {
      const fourFixedRows = fixedRows.slice(0, 4);

      const result = validate({
        currentRows: [...fourFixedRows, weekendRow],
        desired: toDesired(fourFixedRows),
        now: midWeek,
      });

      expect(result.errors).toEqual([]);
      expect(result.totalMinutes).toBe(20 * 60);
      expect(result.rules.weekdayShifts.ok).toBe(false);
    });

    it('lets a CS shrink a saved extra night', () => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow, savedNight],
        desired: [
          ...toDesired([...fixedRows, weekendRow]),
          { templateId: DEM_THEM.id, date: savedNight.date, hours: 2 },
        ],
        now: earlyWeek,
      });

      expect(result.errors).toEqual([]);
      expect(result.totalMinutes).toBe((29 + 2) * 60);
    });

    it('refuses a CS who grows a saved extra night', () => {
      const shortNight = buildRow({
        template: DEM_THEM,
        date: WEEKDAY_DATES[3],
        endTime: '02:00',
      });

      const result = validate({
        currentRows: [...fixedRows, weekendRow, shortNight],
        desired: [
          ...toDesired([...fixedRows, weekendRow]),
          { templateId: DEM_THEM.id, date: shortNight.date, hours: 4 },
        ],
        now: earlyWeek,
      });

      expect(result.errors.some(isClosedError)).toBe(true);
    });

    it('refuses a CS who adds a slot after the deadline', () => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: [
          ...toDesired([...fixedRows, weekendRow]),
          { templateId: WEEKEND_SANG.id, date: SUNDAY },
        ],
        now: midWeek,
      });

      expect(result.errors).toEqual([
        { message: 'Registration for this week is closed.' },
      ]);
    });

    it('refuses a CS who adds one slot while removing another', () => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_SANG.id, date: SUNDAY },
        ],
        now: midWeek,
      });

      expect(result.errors.some(isClosedError)).toBe(true);
    });

    it('refuses a CS save that gives nothing back', () => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: toDesired([...fixedRows, weekendRow]),
        now: midWeek,
      });

      expect(result.errors.some(isClosedError)).toBe(true);
    });

    it('still locks a fixed row after the deadline', () => {
      const result = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: toDesired([...fixedRows.slice(1), weekendRow]),
        now: midWeek,
      });

      expect(result.touchesLockedShift).toBe(true);
    });

    it('still refuses to drop or shrink a row that has already started', () => {
      const afterStart = new Date('2026-12-05T14:00:00Z');

      const dropped = validate({
        currentRows: [...fixedRows, weekendRow],
        desired: toDesired(fixedRows),
        now: afterStart,
      });

      expect(dropped.errors).toEqual([
        {
          message:
            '{template} on {date} has already started and cannot be changed.',
          values: { template: 'Tối muộn', date: '05/12' },
        },
      ]);

      const startedNight = buildRow({
        template: DEM_THEM,
        date: WEEKDAY_DATES[0],
        endTime: '04:00',
      });
      const shrunk = validate({
        currentRows: [...fixedRows, weekendRow, startedNight],
        desired: [
          ...toDesired([...fixedRows, weekendRow]),
          { templateId: DEM_THEM.id, date: startedNight.date, hours: 2 },
        ],
        now: midWeek,
      });

      expect(shrunk.errors).toEqual([
        {
          message:
            '{template} on {date} has already started and cannot be changed.',
          values: { template: 'Đêm (thêm)', date: '30/11' },
        },
      ]);
    });

    it('keeps the weekend maximum after the deadline', () => {
      const crowdedRows = [
        buildRow({ template: WEEKEND_SANG, date: SATURDAY }),
        buildRow({ template: WEEKEND_CHIEU, date: SATURDAY }),
        buildRow({ template: WEEKEND_TOI, date: SATURDAY }),
        buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY }),
      ];

      const result = validate({
        currentRows: [...fixedRows, ...crowdedRows, savedNight],
        desired: [
          ...toDesired([...fixedRows, ...crowdedRows]),
          { templateId: DEM_THEM.id, date: savedNight.date, hours: 2 },
        ],
        now: earlyWeek,
      });

      expect(messagesOf(result.errors)).toEqual([
        'Need {minimum} to {maximum} weekend shifts, you have {actual}.',
      ]);
    });

    it('keeps every weekly rule for a manager after the deadline', () => {
      const result = validate({
        role: 'MANAGER',
        currentRows: [...fixedRows, weekendRow],
        desired: toDesired(fixedRows),
        now: midWeek,
      });

      expect(messagesOf(result.errors)).toEqual([
        'Missing {missingHours}h of the {minimumHours}h minimum.',
        'Need {minimum} to {maximum} weekend shifts, you have {actual}.',
      ]);
    });
  });

  describe('time sanity', () => {
    const fixedRows = buildFixedWeek();

    it('refuses a new slot that has already started', () => {
      const result = validate({
        role: 'MANAGER',
        currentRows: fixedRows,
        desired: [
          ...toDesired(fixedRows),
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
        now: new Date('2026-12-05T14:00:00Z'),
      });

      expect(result.errors).toContainEqual({
        message: 'Cannot register a shift whose time has already passed.',
      });
    });

    it('refuses to drop a saved row that has already started', () => {
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });

      const result = validate({
        role: 'MANAGER',
        currentRows: [...fixedRows, weekendRow],
        desired: toDesired(fixedRows),
        now: new Date('2026-12-05T14:00:00Z'),
      });

      expect(result.errors).toContainEqual({
        message:
          '{template} on {date} has already started and cannot be changed.',
        values: { template: 'Tối muộn', date: '05/12' },
      });
    });

    it('refuses two picks that overlap in time', () => {
      const result = validate({
        currentRows: [
          ...fixedRows,
          buildRow({
            template: DEM,
            date: WEEKDAY_DATES[0],
            memberId: 'member-1',
            source: 'FIXED',
          }),
        ],
        desired: [
          ...toDesired(fixedRows),
          { templateId: DEM.id, date: WEEKDAY_DATES[0] },
          { templateId: DEM_THEM.id, date: WEEKDAY_DATES[0], hours: 3 },
          { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
        ],
      });

      expect(result.errors).toContainEqual({
        message: 'Shifts overlap on {date}.',
        values: { date: '30/11' },
      });
    });
  });

  describe('malformed slots', () => {
    const fixedRows = buildFixedWeek();
    const weekendRow = buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY });
    const currentRows = [...fixedRows, weekendRow];
    const base = toDesired(currentRows);

    it('refuses a slot listed twice', () => {
      const result = validate({
        currentRows,
        desired: [...base, base[base.length - 1]],
      });

      expect(result.errors).toEqual([
        {
          message: '{template} on {date} is listed twice.',
          values: { template: 'Tối muộn', date: '05/12' },
        },
      ]);
    });

    it('refuses an unknown template and an OT template', () => {
      const result = validate({
        currentRows,
        desired: [
          ...base,
          { templateId: 'missing', date: SUNDAY },
          { templateId: OT.id, date: SUNDAY },
        ],
      });

      expect(result.errors).toEqual([
        { message: 'This shift is not available.' },
        {
          message: '{template} on {date} cannot be registered.',
          values: { template: 'OT', date: '06/12' },
        },
      ]);
    });
  });

  describe('rows the registration does not own', () => {
    it('counts a takeover piece on a fixed weekday but never drops it', () => {
      const fixedRows = buildFixedWeek().slice(0, 4);
      const takeover = buildRow({
        template: CHIEU,
        date: WEEKDAY_DATES[4],
        source: 'TAKEOVER',
      });
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });

      const result = validate({
        currentRows: [...fixedRows, takeover, weekendRow],
        desired: toDesired([...fixedRows, weekendRow]),
      });

      expect(result.errors).toEqual([]);
      expect(result.totalMinutes).toBe(29 * 60);
    });

    it('leaves OT out of the hours and the shift counts', () => {
      const fixedRows = buildFixedWeek();
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });
      const otRow = buildRow({
        template: OT,
        date: SUNDAY,
        source: 'OT',
      });

      const result = validate({
        currentRows: [...fixedRows, weekendRow, otRow],
        desired: toDesired([...fixedRows, weekendRow]),
      });

      expect(result.totalMinutes).toBe(29 * 60);
      expect(result.rules.weekendShifts.actual).toBe(1);
    });

    it('ignores cancelled, open and unfilled rows', () => {
      const fixedRows = buildFixedWeek();
      const weekendRow = buildRow({
        template: WEEKEND_TOI_MUON,
        date: SATURDAY,
      });
      const ghosts = ['CANCELLED', 'OPEN', 'UNFILLED'].map((status) =>
        buildRow({ template: WEEKEND_CHIEU, date: SUNDAY, status }),
      );

      const result = validate({
        currentRows: [...fixedRows, weekendRow, ...ghosts],
        desired: toDesired([...fixedRows, weekendRow]),
      });

      expect(result.errors).toEqual([]);
      expect(result.rules.weekendShifts.actual).toBe(1);
    });
  });
});
