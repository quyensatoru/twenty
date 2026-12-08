import { type ShiftSettings } from './shift-settings';

// Spec 5.1. CHECK_OUT_DUE: still checked in after the scheduled end.
// AUTO_CLOSED: the tick closed it with no check-out.
export type MyShiftPhase =
  | 'BEFORE'
  | 'LATE'
  | 'IN_PROGRESS'
  | 'CHECK_OUT_DUE'
  | 'DONE'
  | 'AUTO_CLOSED';

export type MyShiftCard = {
  shiftId: string;
  date: string;
  status: string;
  templateName: string | null;
  templateCode: string | null;
  startTime: string | null;
  endTime: string | null;
  startsAt: string;
  endsAt: string;
  scheduledMinutes: number;
  // At the server's `now`; the screen re-derives it as its clock runs.
  phase: MyShiftPhase;
  checkInAt: string | null;
  checkOutAt: string | null;
  checkInLateMinutes: number | null;
  workingMinutes: number | null;
  handoverNote: string | null;
  checkInOpensAt: string;
  // A check-out before this is paid only up to the check-out (edge 12).
  fullPayCheckOutAt: string;
  autoClosesAt: string;
  autoClosedAt: string | null;
};

export type MyShiftHandover = {
  shiftId: string;
  memberId: string | null;
  memberName: string | null;
  templateName: string | null;
  checkOutAt: string;
  note: string;
};

export type MyShiftNextTeam = {
  templateName: string | null;
  memberNames: string[];
};

export type MyShiftConversation = {
  waitId: string;
  crispConversationId: string | null;
  shopDomain: string | null;
  appName: string | null;
  excerpt: string | null;
  // The customer's first message of this shift.
  customerMessageAt: string;
  isAwaitingReply: boolean;
  // An internal Crisp note was written after that message.
  isNoted: boolean;
  crispUrl: string | null;
};

export type MyShiftWaitingCustomer = {
  id: string;
  shopDomain: string | null;
  appName: string | null;
  customerMessageAt: string;
  crispUrl: string | null;
};

export type MyShiftCrispSummary = {
  shiftId: string;
  date: string;
  templateName: string | null;
  isCurrent: boolean;
  customerMessageCount: number;
  slowCount: number;
  verySlowCount: number;
  waiting: MyShiftWaitingCustomer[];
};

export type MyShiftWeek = {
  weekStart: string;
  workedMinutes: number;
  // Finished OT, paid apart and kept out of the weekly minimum.
  otWorkedMinutes: number;
  registeredMinutes: number;
  minWeeklyMinutes: number;
};

export type MyShiftUpcomingItem = {
  id: string;
  date: string;
  templateName: string | null;
  startTime: string | null;
  endTime: string | null;
  minutes: number;
};

export type MyShiftHistoryKind =
  | 'ON_TIME'
  | 'LATE'
  | 'FORGOT_CHECK_OUT'
  | 'ABSENT';

export type MyShiftHistoryItem = {
  id: string;
  date: string;
  templateName: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  lateMinutes: number | null;
  kind: MyShiftHistoryKind;
  isManuallyEdited: boolean;
};

export type MyShiftRules = Pick<
  ShiftSettings,
  | 'checkInOpensBeforeMinutes'
  | 'noCheckInAlertMinutes'
  | 'earlyCheckOutToleranceMinutes'
  | 'autoCloseAfterMinutes'
  | 'requireCrispNoteOnCheckOut'
  | 'slowReplyMinutes'
  | 'verySlowReplyMinutes'
>;

// GET /cs-shift/my-shift: the caller's own shifts only, plus the handover of
// the shift before theirs and the names of the shift after.
export type MyShiftOverview = {
  now: string;
  today: string;
  rules: MyShiftRules;
  card: MyShiftCard | null;
  // The caller already sent a fix for the auto-closed card's shift.
  hasPendingAttendanceFix: boolean;
  handovers: MyShiftHandover[];
  nextTeam: MyShiftNextTeam | null;
  openConversations: MyShiftConversation[];
  crisp: MyShiftCrispSummary | null;
  week: MyShiftWeek;
  upcoming: MyShiftUpcomingItem[];
  history: MyShiftHistoryItem[];
};
