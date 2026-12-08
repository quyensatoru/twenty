import { type RequestMessage } from './request-message';

// Member references (requesterId, substituteMemberId, reviewerId) and shiftId
// are plain text holding a workspaceMember or shift record id, not relations.
export type ShiftRequestRow = {
  id: string;
  requestType: string | null;
  status: string;
  requesterId: string | null;
  shiftId: string | null;
  parentRequestId: string | null;
  coverMode: string | null;
  substituteMemberId: string | null;
  segmentStartTime: string | null;
  segmentEndTime: string | null;
  swapShiftId: string | null;
  proposedCheckInAt: string | null;
  proposedCheckOutAt: string | null;
  reason: string | null;
  // RAW_JSON with no database default: null reads as empty.
  warnings: RequestMessage[] | null;
  reviewerId: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
};
