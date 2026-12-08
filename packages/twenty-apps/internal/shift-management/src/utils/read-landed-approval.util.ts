import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import { getRootShiftId } from './plan-takeover-split.util';
import { isActiveAssignment } from './registration-rows.util';
import {
  doWindowsOverlap,
  type MinuteWindow,
  readSegmentWindow,
} from './segment-window.util';

// How much of an approval's shift writes are already in the rows. There is no
// transaction, so a run that failed midway leaves the request undecided with
// PARTIAL or COMPLETE writes; COMPLETE leaves only the request status to write.
export type LandedApproval = 'NONE' | 'PARTIAL' | 'COMPLETE';

export type LandedApprovalRequest = Pick<
  ShiftRequestRow,
  | 'id'
  | 'requestType'
  | 'shiftId'
  | 'requesterId'
  | 'substituteMemberId'
  | 'swapShiftId'
>;

export const readRowSpan = (row: ShiftRow): MinuteWindow | null =>
  row.startTime === null || row.endTime === null || row.startsAt === null
    ? null
    : readSegmentWindow({ startTime: row.startTime, endTime: row.endTime });

const isLive = (row: ShiftRow): boolean => row.status !== 'CANCELLED';

const overlapsAnotherLiveRow = (piece: ShiftRow, rows: ShiftRow[]): boolean => {
  const pieceSpan = readRowSpan(piece);

  return rows.some((row) => {
    const span = readRowSpan(row);

    return (
      row.id !== piece.id &&
      isLive(row) &&
      getRootShiftId(row) === getRootShiftId(piece) &&
      span !== null &&
      pieceSpan !== null &&
      doWindowsOverlap(span, pieceSpan)
    );
  });
};

// The takeover piece lands first; the approval is complete once the row it was
// cut from is gone too.
const readLandedClaim = (
  request: LandedApprovalRequest,
  rows: ShiftRow[],
): LandedApproval => {
  const taken = rows.find(
    (row) =>
      row.requestId === request.id &&
      row.memberId === request.requesterId &&
      isLive(row),
  );

  if (taken === undefined) {
    return 'NONE';
  }

  return readRowSpan(taken) === null || overlapsAnotherLiveRow(taken, rows)
    ? 'PARTIAL'
    : 'COMPLETE';
};

// Pieces of a still-live row that carry the leave's id are its split in
// flight, unless a piece held under another request (a claim) shows that the
// split is that claim's.
const readLandedLeave = (
  request: LandedApprovalRequest,
  rows: ShiftRow[],
): LandedApproval => {
  const original = rows.find((row) => row.id === request.shiftId);

  if (original === undefined || original.requestId !== request.id) {
    return 'NONE';
  }

  if (!isLive(original)) {
    return original.cancelledViaRequest ? 'COMPLETE' : 'NONE';
  }

  const originalSpan = readRowSpan(original);
  const pieces = rows.filter((row) => {
    const span = readRowSpan(row);

    return (
      row.id !== original.id &&
      isLive(row) &&
      getRootShiftId(row) === getRootShiftId(original) &&
      span !== null &&
      originalSpan !== null &&
      doWindowsOverlap(span, originalSpan)
    );
  });

  return pieces.some((piece) => piece.requestId === request.id) &&
    !pieces.some(
      (piece) => piece.memberId !== null && piece.requestId !== request.id,
    )
    ? 'PARTIAL'
    : 'NONE';
};

const readLandedSwap = (
  request: LandedApprovalRequest,
  rows: ShiftRow[],
): LandedApproval => {
  const { requesterId, substituteMemberId } = request;

  if (
    requesterId === null ||
    substituteMemberId === null ||
    requesterId === substituteMemberId
  ) {
    return 'NONE';
  }

  const isHeldBy = (shiftId: string | null, memberId: string): boolean =>
    rows.some(
      (row) =>
        row.id === shiftId &&
        isActiveAssignment(row) &&
        row.memberId === memberId,
    );
  const swappedSideCount = [
    isHeldBy(request.shiftId, substituteMemberId),
    isHeldBy(request.swapShiftId, requesterId),
  ].filter(Boolean).length;

  return swappedSideCount === 2
    ? 'COMPLETE'
    : swappedSideCount === 1
      ? 'PARTIAL'
      : 'NONE';
};

export const readLandedApproval = (
  request: LandedApprovalRequest,
  rows: ShiftRow[],
): LandedApproval => {
  switch (request.requestType) {
    case 'CLAIM':
      return readLandedClaim(request, rows);
    case 'LEAVE':
      return readLandedLeave(request, rows);
    case 'SWAP':
      return readLandedSwap(request, rows);
    default:
      return 'NONE';
  }
};
