import { describe, expect, it } from 'vitest';

import { diffRegistration } from '../diff-registration.util';
import {
  buildFixedWeek,
  buildRow,
  DEM_THEM,
  SATURDAY,
  SETTINGS,
  SUNDAY,
  toDesired,
  WEEKEND_CHIEU,
  WEEKEND_TOI_MUON,
} from './registration-fixtures';

// The Saturday 05/12 20:00-24:00 row; it starts at 13:00 UTC.
const SATURDAY_NIGHT_STARTS_AT = '2026-12-05T13:00:00.000Z';

const diff = ({
  currentRows,
  desired,
  now,
  actorMemberId = 'member-1',
}: {
  currentRows: Parameters<typeof diffRegistration>[0]['currentRows'];
  desired: Parameters<typeof diffRegistration>[0]['desired'];
  now: Date;
  actorMemberId?: string;
}) =>
  diffRegistration({
    currentRows,
    desired,
    now,
    settings: SETTINGS,
    actorMemberId,
  });

describe('diffRegistration', () => {
  const now = new Date('2026-11-25T03:00:00Z');

  it('plans nothing when the desired list matches the saved rows', () => {
    const fixedRows = buildFixedWeek();
    const weekendRow = buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY });

    const result = diff({
      currentRows: [...fixedRows, weekendRow],
      desired: toDesired([...fixedRows, weekendRow]),
      now,
    });

    expect(result).toEqual({
      creates: [],
      cancels: [],
      shrinks: [],
      grows: [],
    });
  });

  it('creates the slots that have no saved row', () => {
    const fixedRows = buildFixedWeek();
    const created = [
      { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY },
      { templateId: DEM_THEM.id, date: '2026-11-30', hours: 3 },
    ];

    const result = diff({
      currentRows: fixedRows,
      desired: [...toDesired(fixedRows), ...created],
      now,
    });

    expect(result.creates).toEqual(created);
    expect(result.cancels).toEqual([]);
  });

  it('creates a slot once even when the list repeats it', () => {
    const slot = { templateId: WEEKEND_TOI_MUON.id, date: SATURDAY };

    const result = diff({ currentRows: [], desired: [slot, slot], now });

    expect(result.creates).toEqual([slot]);
  });

  describe('a removed saved row', () => {
    const weekendRow = buildRow({ template: WEEKEND_TOI_MUON, date: SATURDAY });

    it('is cancelled and not late 72h before the start (AC-11)', () => {
      const result = diff({
        currentRows: [weekendRow],
        desired: [],
        now: new Date('2026-12-02T13:00:00Z'),
      });

      expect(weekendRow.startsAt).toBe(SATURDAY_NIGHT_STARTS_AT);
      expect(result.cancels).toEqual([
        { row: weekendRow, isLateCancel: false },
      ]);
    });

    it('is late 30h before the start (AC-28)', () => {
      const result = diff({
        currentRows: [weekendRow],
        desired: [],
        now: new Date('2026-12-04T07:00:00Z'),
      });

      expect(result.cancels).toEqual([{ row: weekendRow, isLateCancel: true }]);
    });

    // 03/12 13:40 ICT is 54h20m before 20:00 on 05/12, so AC-10's own figures
    // sit outside the 48h window; 04/12 13:40 ICT is 30h20m before it.
    it('AC-10 with corrected timing: 03/12 13:40 is outside the 48h window, 04/12 13:40 is late', () => {
      const atBrief = diff({
        currentRows: [weekendRow],
        desired: [],
        now: new Date('2026-12-03T06:40:00Z'),
      });
      const aDayLater = diff({
        currentRows: [weekendRow],
        desired: [],
        now: new Date('2026-12-04T06:40:00Z'),
      });

      expect(atBrief.cancels[0].isLateCancel).toBe(false);
      expect(aDayLater.cancels[0].isLateCancel).toBe(true);
    });

    it('is late only once fewer than lateCancelHours remain', () => {
      const exactlyOnTheLine = new Date('2026-12-03T13:00:00Z');
      const oneMinuteInside = new Date('2026-12-03T13:01:00Z');

      expect(
        diff({ currentRows: [weekendRow], desired: [], now: exactlyOnTheLine })
          .cancels[0].isLateCancel,
      ).toBe(false);
      expect(
        diff({ currentRows: [weekendRow], desired: [], now: oneMinuteInside })
          .cancels[0].isLateCancel,
      ).toBe(true);
    });

    it('reads the notice from lateCancelHours, not a constant', () => {
      const result = diffRegistration({
        currentRows: [weekendRow],
        desired: [],
        now: new Date('2026-12-02T13:00:00Z'),
        settings: { lateCancelHours: 96 },
        actorMemberId: 'member-1',
      });

      expect(result.cancels[0].isLateCancel).toBe(true);
    });

    it("is not late when a manager removes the member's row", () => {
      const result = diff({
        currentRows: [weekendRow],
        desired: [],
        now: new Date('2026-12-05T12:00:00Z'),
        actorMemberId: 'manager-1',
      });

      expect(result.cancels[0].isLateCancel).toBe(false);
    });

    it('is not late for a legacy row with no start instant', () => {
      const legacyRow = { ...weekendRow, startsAt: null };

      const result = diff({
        currentRows: [legacyRow],
        desired: [],
        now: new Date('2026-12-05T12:00:00Z'),
      });

      expect(result.cancels[0].isLateCancel).toBe(false);
    });

    it('cancels every piece of a slot held in two segments', () => {
      const pieces = [
        buildRow({
          template: WEEKEND_CHIEU,
          date: SUNDAY,
          source: 'TAKEOVER',
          endTime: '14:00',
        }),
        buildRow({
          template: WEEKEND_CHIEU,
          date: SUNDAY,
          source: 'TAKEOVER',
          endTime: '16:00',
        }),
      ];

      const result = diff({ currentRows: pieces, desired: [], now });

      expect(result.cancels.map((cancel) => cancel.row)).toEqual(pieces);
    });

    it('never cancels a row that is already cancelled or open', () => {
      const result = diff({
        currentRows: [
          buildRow({
            template: WEEKEND_TOI_MUON,
            date: SATURDAY,
            status: 'CANCELLED',
          }),
          buildRow({
            template: WEEKEND_CHIEU,
            date: SUNDAY,
            status: 'OPEN',
            memberId: null,
          }),
        ],
        desired: [],
        now,
      });

      expect(result.cancels).toEqual([]);
    });
  });

  describe('a saved extra night whose hours change', () => {
    const savedNight = buildRow({
      template: DEM_THEM,
      date: '2026-11-30',
      endTime: '03:00',
    });
    const slot = { templateId: DEM_THEM.id, date: savedNight.date };

    it('shrinks and reports the lost hours as a late cancel when close to the start', () => {
      const result = diff({
        currentRows: [savedNight],
        desired: [{ ...slot, hours: 2 }],
        now: new Date('2026-11-29T05:00:00Z'),
      });

      expect(result.shrinks).toEqual([
        { row: savedNight, hours: 2, isLateCancel: true },
      ]);
      expect(result.cancels).toEqual([]);
      expect(result.grows).toEqual([]);
    });

    it('shrinks without the late flag with plenty of notice', () => {
      const result = diff({
        currentRows: [savedNight],
        desired: [{ ...slot, hours: 2 }],
        now,
      });

      expect(result.shrinks[0].isLateCancel).toBe(false);
    });

    it('grows without a cancel', () => {
      const result = diff({
        currentRows: [savedNight],
        desired: [{ ...slot, hours: 4 }],
        now,
      });

      expect(result.grows).toEqual([{ row: savedNight, hours: 4 }]);
      expect(result.shrinks).toEqual([]);
      expect(result.cancels).toEqual([]);
    });

    it('keeps the row when the hours are unchanged or not sent', () => {
      const unchanged = diff({
        currentRows: [savedNight],
        desired: [{ ...slot, hours: 3 }],
        now,
      });
      const notSent = diff({ currentRows: [savedNight], desired: [slot], now });

      expect(unchanged).toEqual({
        creates: [],
        cancels: [],
        shrinks: [],
        grows: [],
      });
      expect(notSent).toEqual(unchanged);
    });
  });
});
