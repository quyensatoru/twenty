import { describe, expect, it } from 'vitest';

import { readLandedApproval } from '../read-landed-approval.util';
import { buildRequest, buildSegmentRow, SUNDAY } from './request-fixtures';

// The evening shift 19:00-24:00 of Thursday, given up by its holder.
const leaveRow = buildSegmentRow({ needsCover: true, requestId: 'leave-1' });
const splitLeaveRow = {
  ...leaveRow,
  status: 'CANCELLED',
  cancelledViaRequest: true,
  needsCover: false,
};
const buildPiece = ({
  id,
  memberId,
  requestId,
  startTime,
  endTime,
}: {
  id: string;
  memberId: string | null;
  requestId: string;
  startTime: string;
  endTime: string;
}) =>
  buildSegmentRow({
    id,
    memberId,
    requestId,
    startTime,
    endTime,
    status: memberId === null ? 'OPEN' : 'UPCOMING',
    source: 'TAKEOVER',
    needsCover: memberId === null,
    originShiftId: 'shift-evening',
  });

const CLAIM = buildRequest({
  id: 'claim-1',
  requestType: 'CLAIM',
  status: 'PENDING',
  requesterId: 'member-claimant',
  parentRequestId: 'leave-1',
  segmentStartTime: '19:00',
  segmentEndTime: '22:00',
});
const claimPiece = buildPiece({
  id: 'piece-claim',
  memberId: 'member-claimant',
  requestId: 'claim-1',
  startTime: '19:00',
  endTime: '22:00',
});
const claimOpenPiece = buildPiece({
  id: 'piece-open',
  memberId: null,
  requestId: 'leave-1',
  startTime: '22:00',
  endTime: '24:00',
});

describe('readLandedApproval: a claim', () => {
  it('finds nothing before any write', () => {
    expect(readLandedApproval(CLAIM, [leaveRow])).toBe('NONE');
  });

  it('is partial once the takeover piece landed but the row it was cut from is still live', () => {
    expect(readLandedApproval(CLAIM, [leaveRow, claimPiece])).toBe('PARTIAL');
    expect(
      readLandedApproval(CLAIM, [leaveRow, claimPiece, claimOpenPiece]),
    ).toBe('PARTIAL');
  });

  it('is complete once the row it was cut from is gone', () => {
    expect(
      readLandedApproval(CLAIM, [splitLeaveRow, claimPiece, claimOpenPiece]),
    ).toBe('COMPLETE');
  });

  it('ignores a takeover piece that was cancelled since', () => {
    expect(
      readLandedApproval(CLAIM, [
        leaveRow,
        { ...claimPiece, status: 'CANCELLED' },
      ]),
    ).toBe('NONE');
  });
});

describe('readLandedApproval: a leave', () => {
  const LEAVE = buildRequest({
    id: 'leave-1',
    status: 'PENDING',
    coverMode: 'ARRANGED',
    substituteMemberId: 'member-substitute',
    segmentStartTime: '19:00',
    segmentEndTime: '22:00',
  });
  const substitutePiece = buildPiece({
    id: 'piece-substitute',
    memberId: 'member-substitute',
    requestId: 'leave-1',
    startTime: '19:00',
    endTime: '22:00',
  });

  it('finds nothing before any write', () => {
    expect(readLandedApproval(LEAVE, [leaveRow])).toBe('NONE');
  });

  it("is partial once the leave's pieces landed but its row is still live", () => {
    expect(readLandedApproval(LEAVE, [leaveRow, substitutePiece])).toBe(
      'PARTIAL',
    );
    expect(
      readLandedApproval(LEAVE, [leaveRow, substitutePiece, claimOpenPiece]),
    ).toBe('PARTIAL');
  });

  it('is complete once its row was split away', () => {
    expect(
      readLandedApproval(LEAVE, [
        splitLeaveRow,
        substitutePiece,
        claimOpenPiece,
      ]),
    ).toBe('COMPLETE');
  });

  it("leaves a claim's split in flight to the claim", () => {
    expect(
      readLandedApproval(LEAVE, [leaveRow, claimPiece, claimOpenPiece]),
    ).toBe('NONE');
  });

  it('keeps a row dropped in registration out of it', () => {
    expect(
      readLandedApproval(LEAVE, [
        { ...leaveRow, status: 'CANCELLED', cancelledViaRequest: false },
      ]),
    ).toBe('NONE');
  });
});

describe('readLandedApproval: a swap', () => {
  const SWAP = buildRequest({
    id: 'swap-1',
    requestType: 'SWAP',
    status: 'PENDING',
    shiftId: 'own',
    swapShiftId: 'other',
    substituteMemberId: 'member-claimant',
  });
  const ownRow = buildSegmentRow({ id: 'own' });
  const otherRow = buildSegmentRow({
    id: 'other',
    date: SUNDAY,
    memberId: 'member-claimant',
  });
  const swappedOwn = { ...ownRow, memberId: 'member-claimant' };
  const swappedOther = { ...otherRow, memberId: 'member-requester' };

  it('finds nothing before any write', () => {
    expect(readLandedApproval(SWAP, [ownRow, otherRow])).toBe('NONE');
  });

  it('is partial with either holder exchanged', () => {
    expect(readLandedApproval(SWAP, [swappedOwn, otherRow])).toBe('PARTIAL');
    expect(readLandedApproval(SWAP, [ownRow, swappedOther])).toBe('PARTIAL');
  });

  it('is complete with both holders exchanged, even once a shift started', () => {
    expect(
      readLandedApproval(SWAP, [
        { ...swappedOwn, status: 'IN_PROGRESS' },
        swappedOther,
      ]),
    ).toBe('COMPLETE');
  });

  it('ignores a swapped row that was cancelled since', () => {
    expect(
      readLandedApproval(SWAP, [
        { ...swappedOwn, status: 'CANCELLED' },
        otherRow,
      ]),
    ).toBe('NONE');
  });
});

it('finds nothing for an attendance fix', () => {
  expect(
    readLandedApproval(
      buildRequest({ requestType: 'ATTENDANCE_FIX', status: 'PENDING' }),
      [buildSegmentRow({ checkInAt: '2026-12-10T12:00:00.000Z' })],
    ),
  ).toBe('NONE');
});
