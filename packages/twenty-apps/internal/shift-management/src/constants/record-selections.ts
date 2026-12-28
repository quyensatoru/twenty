import { SHIFT_SETTING_DEFAULTS } from './shift-setting-defaults';

// GraphQL selection sets, in one place so a route can never accidentally widen
// what it reads: a column a selection omits is never read out of the database.

export const SHIFT_SELECTION = {
  id: true,
  name: true,
  date: true,
  status: true,
  templateCode: true,
  templateName: true,
  startTime: true,
  endTime: true,
  checkInAt: true,
  checkOutAt: true,
  checkInLateMinutes: true,
  workingMinutes: true,
  rateMultiplier: true,
  handoverNote: true,
  cancelReason: true,
  cancelCategory: true,
  cancelledAt: true,
  memberId: true,
  shiftTemplateId: true,
  startsAt: true,
  endsAt: true,
  source: true,
  attendanceSource: true,
  needsCover: true,
  requestId: true,
  originShiftId: true,
  savedAt: true,
  cancelledById: true,
  cancelledViaRequest: true,
  isLateCancel: true,
  previousStartTime: true,
  previousEndTime: true,
  cancelSeenAt: true,
  isManuallyEdited: true,
  crispNotesConfirmed: true,
  autoClosedAt: true,
} as const;

// What the registration screen needs of a shift: no attendance, no pay, no
// cancel detail, so the same selection can safely list other members' slots.
export const SHIFT_REGISTRATION_SELECTION = {
  id: true,
  date: true,
  status: true,
  memberId: true,
  shiftTemplateId: true,
  templateCode: true,
  templateName: true,
  startTime: true,
  endTime: true,
  startsAt: true,
  endsAt: true,
  source: true,
  savedAt: true,
  previousStartTime: true,
  previousEndTime: true,
  isLateCancel: true,
  originShiftId: true,
  cancelledAt: true,
  cancelledViaRequest: true,
} as const;

// What the attendance table shows of a segment, for the whole team (a CS reads
// it read-only). No pay (rateMultiplier) and no cancel detail.
export const SHIFT_ATTENDANCE_SELECTION = {
  id: true,
  date: true,
  status: true,
  memberId: true,
  shiftTemplateId: true,
  templateCode: true,
  templateName: true,
  startTime: true,
  endTime: true,
  startsAt: true,
  endsAt: true,
  checkInAt: true,
  checkOutAt: true,
  checkInLateMinutes: true,
  workingMinutes: true,
  attendanceSource: true,
  isManuallyEdited: true,
  autoClosedAt: true,
  handoverNote: true,
} as const;

// What the schedule shows of a segment, for the whole team (a CS reads it
// read-only): attendance and the cancel trail, never pay.
export const SCHEDULE_SHIFT_SELECTION = {
  id: true,
  date: true,
  status: true,
  memberId: true,
  shiftTemplateId: true,
  templateCode: true,
  templateName: true,
  startTime: true,
  endTime: true,
  startsAt: true,
  endsAt: true,
  source: true,
  checkInAt: true,
  checkOutAt: true,
  checkInLateMinutes: true,
  needsCover: true,
  originShiftId: true,
  savedAt: true,
  cancelledAt: true,
  cancelledById: true,
  cancelledViaRequest: true,
  isLateCancel: true,
  previousStartTime: true,
  previousEndTime: true,
  cancelSeenAt: true,
} as const;

export const SHIFT_WEEK_SUBMISSION_SELECTION = {
  id: true,
  weekStart: true,
  memberId: true,
  firstSubmittedAt: true,
  lastSubmittedAt: true,
} as const;

export const SHIFT_TEMPLATE_SELECTION = {
  id: true,
  name: true,
  code: true,
  startTime: true,
  endTime: true,
  dayKind: true,
  earlyCheckInMinutes: true,
  lateCheckOutMinutes: true,
  salaryPerHour: true,
  color: true,
  isActive: true,
  headcount: true,
  isRequired: true,
  fixedMemberIds: true,
  allowedMemberIds: true,
  minHours: true,
  maxHours: true,
} as const;

export const SPECIAL_DAY_SELECTION = {
  id: true,
  name: true,
  kind: true,
  month: true,
  day: true,
  date: true,
  multiplier: true,
  isActive: true,
} as const;

export const SHIFT_MEMBER_SELECTION = {
  id: true,
  memberId: true,
  memberRole: true,
  crispName: true,
  mattermostUserId: true,
  isActive: true,
  leftAt: true,
} as const;

// Derived from the defaults so a new rule can never be written without being
// read back.
export const SHIFT_SETTING_SELECTION: Record<string, boolean> = {
  id: true,
  ...Object.fromEntries(
    Object.keys(SHIFT_SETTING_DEFAULTS).map((key) => [key, true]),
  ),
  crispCursorAt: true,
  crispCursorId: true,
  crispSyncedAt: true,
};

// What the requests screens show of a segment, for the whole team: no pay
// and no cancel detail. Punches are there for an attendance fix.
export const REQUEST_SHIFT_SELECTION = {
  id: true,
  date: true,
  status: true,
  memberId: true,
  shiftTemplateId: true,
  templateCode: true,
  templateName: true,
  startTime: true,
  endTime: true,
  startsAt: true,
  endsAt: true,
  source: true,
  needsCover: true,
  requestId: true,
  originShiftId: true,
  checkInAt: true,
  checkOutAt: true,
} as const;

export const SHIFT_REQUEST_SELECTION = {
  id: true,
  requestType: true,
  status: true,
  requesterId: true,
  shiftId: true,
  parentRequestId: true,
  coverMode: true,
  substituteMemberId: true,
  segmentStartTime: true,
  segmentEndTime: true,
  swapShiftId: true,
  proposedCheckInAt: true,
  proposedCheckOutAt: true,
  reason: true,
  warnings: true,
  reviewerId: true,
  reviewedAt: true,
  reviewNote: true,
  createdAt: true,
} as const;

export const CRISP_RESPONSE_WAIT_SELECTION = {
  id: true,
  name: true,
  crispConversationId: true,
  sessionId: true,
  websiteId: true,
  appName: true,
  shopDomain: true,
  customerMessageAt: true,
  endedAt: true,
  endedBy: true,
  waitMinutes: true,
  level: true,
  memberIds: true,
  shiftIds: true,
  isOutsideShift: true,
  alertSentAt: true,
  ignoredById: true,
  ignoreReason: true,
  ignoredAt: true,
} as const;

export const MONTHLY_TIMESHEET_SELECTION = {
  id: true,
  month: true,
  memberId: true,
  shiftCount: true,
  regularMinutes: true,
  holiday15Minutes: true,
  holiday2Minutes: true,
  convertedMinutes: true,
  lateCount: true,
  lateMinutes: true,
  missedPunchCount: true,
  lateCancelCount: true,
  lateCancelMinutes: true,
  slowReplyCount: true,
  verySlowReplyCount: true,
  confirmation: true,
  disputeNote: true,
  resolutionNote: true,
  lockedAt: true,
  computedAt: true,
  reopenedAt: true,
} as const;

// What the timesheet reads of a segment, for the figures and for the
// per-shift detail of one member.
export const TIMESHEET_SHIFT_SELECTION = {
  id: true,
  date: true,
  memberId: true,
  status: true,
  templateCode: true,
  templateName: true,
  startTime: true,
  endTime: true,
  startsAt: true,
  endsAt: true,
  checkInAt: true,
  checkOutAt: true,
  checkInLateMinutes: true,
  workingMinutes: true,
  rateMultiplier: true,
  source: true,
  isLateCancel: true,
  previousStartTime: true,
  previousEndTime: true,
  cancelledViaRequest: true,
} as const;

export const SHIFT_NOTIFICATION_SELECTION = {
  id: true,
  recipientMemberId: true,
  kind: true,
  title: true,
  body: true,
  linkPath: true,
  dedupeKey: true,
  readAt: true,
  mattermostStatus: true,
  mattermostError: true,
  createdAt: true,
} as const;

// What the bell shows. The delivery columns (dedupeKey, mattermostStatus,
// mattermostError) are operator detail a member never needs.
export const SHIFT_NOTIFICATION_BELL_SELECTION = {
  id: true,
  kind: true,
  title: true,
  body: true,
  linkPath: true,
  readAt: true,
  createdAt: true,
} as const;

// What wait attribution and the Crisp screen read of a segment: no
// attendance, no pay, no cancel detail.
export const CRISP_SHIFT_SELECTION = {
  id: true,
  date: true,
  memberId: true,
  status: true,
  templateName: true,
  templateCode: true,
  startTime: true,
  endTime: true,
  startsAt: true,
  endsAt: true,
} as const;

// What My shift reads of the team's segments around the caller's: who held
// the slot before and after, and the handover note left at check-out.
export const MY_SHIFT_TEAM_SELECTION = {
  id: true,
  date: true,
  memberId: true,
  status: true,
  templateName: true,
  templateCode: true,
  startTime: true,
  endTime: true,
  startsAt: true,
  endsAt: true,
  checkOutAt: true,
  handoverNote: true,
} as const;

export const APP_REVIEW_SELECTION = {
  id: true,
  appName: true,
  externalId: true,
  storeName: true,
  shopDomain: true,
  rating: true,
  body: true,
  isUpdate: true,
  publishedAt: true,
  lastEmailAt: true,
  reviewUrl: true,
  crispMessageId: true,
  originalRating: true,
  ratingCountedAt: true,
  removedAt: true,
  csMemberId: true,
  bonusDecision: true,
  isDeductionExempt: true,
} as const;

export const BONUS_ITEM_SELECTION = {
  id: true,
  kind: true,
  status: true,
  memberId: true,
  occurredOn: true,
  appName: true,
  shopDomain: true,
  chatUrl: true,
  note: true,
  oldPlanPrice: true,
  newPlanPrice: true,
  trialEndsOn: true,
  reviewId: true,
  shiftId: true,
  quantity: true,
  manualAmount: true,
  submittedById: true,
  decidedById: true,
  decidedAt: true,
  decisionNote: true,
  createdAt: true,
} as const;

export const BONUS_DISPUTE_SELECTION = {
  id: true,
  lineKey: true,
  month: true,
  memberId: true,
  reason: true,
  status: true,
  reply: true,
  resolvedById: true,
  resolvedAt: true,
} as const;

export const BONUS_MONTH_SELECTION = {
  id: true,
  month: true,
  configPatch: true,
  memberInputs: true,
  snapshot: true,
  closedAt: true,
  closedById: true,
} as const;
