import { describe, expect, it } from 'vitest';

import {
  buildWholeRowPiece,
  getRootShiftId,
  planTakeoverSplit,
} from '../plan-takeover-split.util';
import { buildSegmentRow, REQUEST_NOW, THURSDAY } from './request-fixtures';

describe('planTakeoverSplit', () => {
  const evening = buildSegmentRow({ rateMultiplier: 2 });

  it('splits 19:00-24:00 taken 19:00-22:00 into TAKEOVER 19-22 and OPEN 22-24 (AC-16)', () => {
    const split = planTakeoverSplit({
      original: evening,
      window: { startTime: '19:00', endTime: '22:00' },
      substituteId: 'member-claimant',
      requestId: 'claim-1',
      openRequestId: 'leave-1',
      takeoverMinHours: 2,
      now: REQUEST_NOW,
    });

    expect(split.cancel).toEqual({
      id: 'shift-evening',
      data: {
        status: 'CANCELLED',
        cancelledViaRequest: true,
        needsCover: false,
      },
    });
    expect(split.create).toEqual([
      expect.objectContaining({
        date: THURSDAY,
        memberId: 'member-claimant',
        startTime: '19:00',
        endTime: '22:00',
        startsAt: '2026-12-10T12:00:00.000Z',
        endsAt: '2026-12-10T15:00:00.000Z',
        status: 'UPCOMING',
        source: 'TAKEOVER',
        needsCover: false,
        requestId: 'claim-1',
        originShiftId: 'shift-evening',
        shiftTemplateId: 'template-evening',
        rateMultiplier: 2,
      }),
      expect.objectContaining({
        memberId: null,
        startTime: '22:00',
        endTime: '24:00',
        endsAt: '2026-12-10T17:00:00.000Z',
        status: 'OPEN',
        source: 'TAKEOVER',
        needsCover: true,
        requestId: 'leave-1',
        originShiftId: 'shift-evening',
      }),
    ]);
    expect(split.openPieces).toEqual([
      {
        startTime: '22:00',
        endTime: '24:00',
        minutes: 120,
        isManagerOnly: false,
      },
    ]);
  });

  it('leaves a 1h OPEN piece of a 4h shift taken 3h, flagged manager-only', () => {
    const split = planTakeoverSplit({
      original: buildSegmentRow({ startTime: '20:00', endTime: '24:00' }),
      window: { startTime: '20:00', endTime: '23:00' },
      substituteId: 'member-claimant',
      requestId: 'claim-1',
      openRequestId: null,
      takeoverMinHours: 2,
      now: REQUEST_NOW,
    });

    expect(
      split.create.map((draft) => [
        draft.startTime,
        draft.endTime,
        draft.status,
      ]),
    ).toEqual([
      ['20:00', '23:00', 'UPCOMING'],
      ['23:00', '24:00', 'OPEN'],
    ]);
    expect(split.openPieces).toEqual([
      {
        startTime: '23:00',
        endTime: '24:00',
        minutes: 60,
        isManagerOnly: true,
      },
    ]);
  });

  it('keeps an open piece on both sides of a middle window, in time order', () => {
    const split = planTakeoverSplit({
      original: evening,
      window: { startTime: '20:00', endTime: '22:00' },
      substituteId: 'member-claimant',
      requestId: 'claim-1',
      openRequestId: 'leave-1',
      takeoverMinHours: 2,
      now: REQUEST_NOW,
    });

    expect(
      split.create.map(
        (draft) => `${draft.startTime}-${draft.endTime}:${draft.status}`,
      ),
    ).toEqual(['19:00-20:00:OPEN', '20:00-22:00:UPCOMING', '22:00-24:00:OPEN']);
  });

  it('never gives a piece the FIXED source, and points every piece at the first row', () => {
    const piece = buildSegmentRow({
      id: 'open-piece',
      memberId: null,
      status: 'OPEN',
      source: 'TAKEOVER',
      originShiftId: 'shift-evening',
      startTime: '22:00',
      endTime: '24:00',
    });
    const split = planTakeoverSplit({
      original: piece,
      window: { startTime: '22:00', endTime: '24:00' },
      substituteId: 'member-claimant',
      requestId: 'claim-2',
      openRequestId: 'leave-1',
      takeoverMinHours: 2,
      now: REQUEST_NOW,
    });

    expect(split.create).toEqual([
      expect.objectContaining({
        source: 'TAKEOVER',
        originShiftId: 'shift-evening',
      }),
    ]);
    expect(getRootShiftId(piece)).toBe('shift-evening');
  });

  it('hands the whole row to the team when nobody takes it', () => {
    const split = planTakeoverSplit({
      original: evening,
      window: null,
      substituteId: null,
      requestId: 'leave-1',
      openRequestId: 'leave-1',
      takeoverMinHours: 2,
      now: REQUEST_NOW,
    });

    expect(split.create).toEqual([
      expect.objectContaining({
        memberId: null,
        status: 'OPEN',
        startTime: '19:00',
        endTime: '24:00',
      }),
    ]);
  });

  it('keeps an UNFILLED row unfilled for what is left', () => {
    const split = planTakeoverSplit({
      original: buildSegmentRow({ memberId: null, status: 'UNFILLED' }),
      window: { startTime: '19:00', endTime: '22:00' },
      substituteId: 'manager-pick',
      requestId: 'claim-1',
      openRequestId: null,
      takeoverMinHours: 2,
      now: REQUEST_NOW,
    });

    expect(split.create.map((draft) => draft.status)).toEqual([
      'UPCOMING',
      'UNFILLED',
    ]);
  });

  it('refuses a window outside the row', () => {
    expect(() =>
      planTakeoverSplit({
        original: evening,
        window: { startTime: '18:00', endTime: '20:00' },
        substituteId: 'member-claimant',
        requestId: 'claim-1',
        openRequestId: null,
        takeoverMinHours: 2,
        now: REQUEST_NOW,
      }),
    ).toThrow('outside the shift');
  });

  it('offers a whole row as one piece', () => {
    expect(buildWholeRowPiece(evening, 2)).toEqual({
      startTime: '19:00',
      endTime: '24:00',
      minutes: 300,
      isManagerOnly: false,
    });
  });
});
