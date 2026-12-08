import { describe, expect, it } from 'vitest';

import { type RequestView } from '../../../../../types/requests-overview';
import {
  canCancelRequest,
  findLinkedRequestId,
  groupRequestCards,
  isAskedToCover,
  listClaimWindows,
  pinFirst,
  readCoverDeadline,
  readHoursUntil,
  readRemainingPieces,
} from '../requests-view.util';

// Mon 07/12 19:00–24:00 ICT.
const EVENING = {
  startTime: '19:00',
  endTime: '24:00',
  startsAt: '2026-12-07T12:00:00.000Z',
};
const BEFORE = Date.parse('2026-12-07T03:00:00.000Z');

const piece = (startTime: string, endTime: string, canClaim = true) => ({
  startTime,
  endTime,
  minutes: 0,
  isManagerOnly: false,
  canClaim,
});

const describeWindows = (windows: ReturnType<typeof listClaimWindows>) =>
  windows.map((window) => `${window.startTime}-${window.endTime}`);

describe('listClaimWindows', () => {
  it('offers every whole-hour window of 2h up to the whole shift, longest first', () => {
    const windows = listClaimWindows({
      segment: { ...EVENING, freePieces: [piece('19:00', '24:00')] },
      takeoverMinHours: 2,
      nowMilliseconds: BEFORE,
    });

    expect(describeWindows(windows)).toEqual([
      '19:00-24:00',
      '19:00-23:00',
      '20:00-24:00',
      '19:00-22:00',
      '20:00-23:00',
      '21:00-24:00',
      '19:00-21:00',
      '20:00-22:00',
      '21:00-23:00',
      '22:00-24:00',
    ]);
    expect(windows[0]).toMatchObject({ minutes: 300, isWholeSegment: true });
    expect(windows[1].isWholeSegment).toBe(false);
  });

  it('stays inside the free piece left by an earlier claim', () => {
    const windows = listClaimWindows({
      segment: {
        startTime: '14:00',
        endTime: '19:00',
        startsAt: '2026-12-07T07:00:00.000Z',
        freePieces: [piece('17:00', '19:00')],
      },
      takeoverMinHours: 2,
      nowMilliseconds: BEFORE,
    });

    expect(describeWindows(windows)).toEqual(['17:00-19:00']);
  });

  it('drops windows that started and pieces the caller may not take', () => {
    expect(
      describeWindows(
        listClaimWindows({
          segment: { ...EVENING, freePieces: [piece('19:00', '24:00')] },
          takeoverMinHours: 2,
          nowMilliseconds: Date.parse('2026-12-07T13:30:00.000Z'),
        }),
      ),
    ).toEqual(['21:00-24:00', '21:00-23:00', '22:00-24:00']);
    expect(
      listClaimWindows({
        segment: { ...EVENING, freePieces: [piece('19:00', '24:00', false)] },
        takeoverMinHours: 2,
        nowMilliseconds: BEFORE,
      }),
    ).toEqual([]);
  });

  it('crosses midnight on a night shift', () => {
    expect(
      describeWindows(
        listClaimWindows({
          segment: {
            startTime: '22:00',
            endTime: '02:00',
            startsAt: '2026-12-07T15:00:00.000Z',
            freePieces: [piece('22:00', '02:00')],
          },
          takeoverMinHours: 3,
          nowMilliseconds: BEFORE,
        }),
      ),
    ).toEqual(['22:00-02:00', '22:00-01:00', '23:00-02:00']);
  });
});

describe('readRemainingPieces', () => {
  it('names what stays open once the window is taken', () => {
    expect(
      readRemainingPieces(
        { ...EVENING, freePieces: [piece('19:00', '24:00')] },
        { startTime: '19:00', endTime: '22:00' },
      ),
    ).toEqual([{ startTime: '22:00', endTime: '24:00', minutes: 120 }]);
  });
});

const buildView = (overrides: Partial<RequestView>): RequestView => ({
  id: 'request',
  requestType: 'LEAVE',
  status: 'PENDING',
  requesterId: 'member-1',
  shiftId: 'shift-1',
  parentRequestId: null,
  coverMode: 'OPEN_TEAM',
  substituteMemberId: null,
  segmentStartTime: null,
  segmentEndTime: null,
  swapShiftId: null,
  proposedCheckInAt: null,
  proposedCheckOutAt: null,
  reason: 'Family',
  warnings: null,
  reviewerId: null,
  reviewedAt: null,
  reviewNote: null,
  createdAt: '2026-12-03T02:40:00.000Z',
  requesterName: 'Vy VTK',
  substituteName: null,
  reviewerName: null,
  holderName: 'Vy VTK',
  shift: null,
  swapShift: null,
  claims: [],
  ...overrides,
});

describe('groupRequestCards', () => {
  it('folds a pending claim into the listed leave it answers', () => {
    const leave = buildView({ id: 'leave', status: 'OPEN_FOR_COVER' });
    const claim = buildView({
      id: 'claim',
      requestType: 'CLAIM',
      parentRequestId: 'leave',
    });
    const orphanClaim = buildView({
      id: 'orphan',
      requestType: 'CLAIM',
      parentRequestId: 'other-leave',
    });
    const fix = buildView({ id: 'fix', requestType: 'ATTENDANCE_FIX' });

    expect(
      groupRequestCards([claim, leave, orphanClaim, fix]).map((card) => [
        card.request.id,
        card.claims.map((folded) => folded.id),
      ]),
    ).toEqual([
      ['leave', ['claim']],
      ['orphan', []],
      ['fix', []],
    ]);
  });

  it('keeps a decided claim as its own card', () => {
    const leave = buildView({ id: 'leave', status: 'APPROVED' });
    const claim = buildView({
      id: 'claim',
      requestType: 'CLAIM',
      status: 'APPROVED',
      parentRequestId: 'leave',
    });

    expect(groupRequestCards([leave, claim])).toHaveLength(2);
  });
});

describe('readHoursUntil and readCoverDeadline', () => {
  it('counts whole hours to a future instant only', () => {
    expect(readHoursUntil(EVENING.startsAt, BEFORE)).toBe(9);
    expect(readHoursUntil(EVENING.startsAt, Date.parse(EVENING.startsAt))).toBe(
      null,
    );
    expect(readHoursUntil(null, BEFORE)).toBeNull();
  });

  it('puts the cover deadline the set hours before the start', () => {
    expect(readCoverDeadline(EVENING.startsAt, 2)).toBe(
      '2026-12-07T10:00:00.000Z',
    );
  });
});

describe('canCancelRequest', () => {
  const shift = { startsAt: EVENING.startsAt } as RequestView['shift'];

  it('lets the requester take a leave back until the shift starts', () => {
    const leave = buildView({ status: 'APPROVED', shift });

    expect(
      canCancelRequest({
        request: leave,
        callerId: 'member-1',
        nowMilliseconds: BEFORE,
      }),
    ).toBe(true);
    expect(
      canCancelRequest({
        request: leave,
        callerId: 'member-1',
        nowMilliseconds: Date.parse(EVENING.startsAt),
      }),
    ).toBe(false);
    expect(
      canCancelRequest({
        request: leave,
        callerId: 'member-2',
        nowMilliseconds: BEFORE,
      }),
    ).toBe(false);
  });

  it('lets any other request go back only while pending', () => {
    expect(
      canCancelRequest({
        request: buildView({ requestType: 'SWAP', status: 'PENDING' }),
        callerId: 'member-1',
        nowMilliseconds: BEFORE,
      }),
    ).toBe(true);
    expect(
      canCancelRequest({
        request: buildView({ requestType: 'SWAP', status: 'APPROVED' }),
        callerId: 'member-1',
        nowMilliseconds: BEFORE,
      }),
    ).toBe(false);
  });
});

describe('isAskedToCover', () => {
  it('is the named substitute of a pending leave', () => {
    const leave = buildView({
      coverMode: 'ARRANGED',
      substituteMemberId: 'member-2',
    });

    expect(isAskedToCover(leave, 'member-2')).toBe(true);
    expect(isAskedToCover(leave, 'member-1')).toBe(false);
    expect(isAskedToCover({ ...leave, status: 'APPROVED' }, 'member-2')).toBe(
      false,
    );
  });
});

describe('findLinkedRequestId', () => {
  const requests = [
    buildView({
      id: 'swap',
      requestType: 'SWAP',
      shiftId: 'a',
      swapShiftId: 'b',
    }),
    buildView({ id: 'leave', shiftId: 'c' }),
  ];

  it('prefers the named request, then the first one about the shift', () => {
    expect(
      findLinkedRequestId(requests, { requestId: 'leave', shiftId: 'a' }),
    ).toBe('leave');
    expect(
      findLinkedRequestId(requests, { requestId: 'gone', shiftId: 'b' }),
    ).toBe('swap');
    expect(
      findLinkedRequestId(requests, { requestId: null, shiftId: 'z' }),
    ).toBeNull();
  });

  it('leaves a shift link to the open segment for a CS, not their own claim', () => {
    expect(
      findLinkedRequestId(
        [buildView({ id: 'own-claim', requestType: 'CLAIM', shiftId: 'c' })],
        { requestId: null, shiftId: 'c' },
        false,
      ),
    ).toBeNull();
    expect(
      findLinkedRequestId(
        requests,
        { requestId: 'leave', shiftId: null },
        false,
      ),
    ).toBe('leave');
  });
});

describe('pinFirst', () => {
  it('moves the pinned items ahead and keeps the order otherwise', () => {
    expect(pinFirst([1, 2, 3, 4], (item) => item === 3)).toEqual([3, 1, 2, 4]);
  });
});
