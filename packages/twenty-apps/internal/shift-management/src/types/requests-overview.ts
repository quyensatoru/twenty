import { type REQUEST_SHIFT_SELECTION } from '../constants/record-selections';
import { type RequestMessage } from './request-message';
import { type ShiftRequestRow } from './shift-request-row';
import { type ShiftRow } from './shift-row';

export type RequestShift = Pick<ShiftRow, keyof typeof REQUEST_SHIFT_SELECTION>;

export type RequestClaimView = ShiftRequestRow & {
  requesterName: string | null;
};

export type RequestView = ShiftRequestRow & {
  requesterName: string | null;
  substituteName: string | null;
  reviewerName: string | null;
  // Who holds `shift` now (for a claim: who gave the hours up).
  holderName: string | null;
  shift: RequestShift | null;
  swapShift: RequestShift | null;
  claims: RequestClaimView[];
};

// One shift as the "+ Tạo đơn" form lists it.
export type RequestFormShift = {
  id: string;
  date: string;
  status: string;
  templateName: string | null;
  templateCode: string | null;
  startTime: string | null;
  endTime: string | null;
  startsAt: string;
  endsAt: string;
  minutes: number;
  needsCover: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  memberId: string | null;
  memberName: string | null;
};

export type RequestFormUpcomingShift = RequestFormShift & {
  // Hours the week of this shift keeps once it is given up (OT left out).
  weekMinutesAfterLeave: number;
};

export type RequestFormOptions = {
  upcomingShifts: RequestFormUpcomingShift[];
  // Started own shifts nobody checked in to: a leave on one is a late cancel.
  lateShifts: RequestFormUpcomingShift[];
  // Started shifts of the caller an attendance fix can be about.
  pastShifts: RequestFormShift[];
  // Other members' upcoming shifts a swap can target.
  teamShifts: RequestFormShift[];
  minWeeklyMinutes: number;
  uncoveredDeadlineHours: number;
};

export type RequestImpactItem = {
  key: string;
  shiftId: string | null;
  date: string;
  templateName: string | null;
  startTime: string | null;
  endTime: string | null;
  memberId: string | null;
  memberName: string | null;
  status: string;
  // Written or created by the approval.
  isChanged: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  workingMinutes: number | null;
};

export type RequestImpactHours = {
  memberId: string;
  memberName: string | null;
  beforeMinutes: number;
  afterMinutes: number;
};

// "Ảnh hưởng tới lịch": the rows an approval touches, before and after, as
// planned by the approval itself. `error` is why approving would fail now.
export type RequestImpact = {
  before: RequestImpactItem[];
  after: RequestImpactItem[];
  hours: RequestImpactHours[];
  minWeeklyMinutes: number;
  error: RequestMessage | null;
};

export type RequestMemberOption = {
  memberId: string;
  memberName: string | null;
};

// GET /cs-shift/requests
export type RequestsOverview = {
  now: string;
  callerId: string;
  canManage: boolean;
  requests: RequestView[];
  members: RequestMemberOption[];
  takeoverMinHours: number;
  // The caller's "+ Tạo đơn" options; null for a manager.
  form: RequestFormOptions | null;
  // Undecided requests only, for a manager.
  impacts: Record<string, RequestImpact>;
};
