// Spec 3.2 defaults. A route reads the shiftSetting row and falls back to
// these for any column the row leaves empty, so no rule number is hard-coded
// in a route.
export const SHIFT_SETTING_DEFAULTS = {
  minWeeklyHours: 29,
  minWeekdayShifts: 5,
  weekendShiftsMin: 1,
  weekendShiftsMax: 3,
  registrationDeadlineTime: '23:59', // Sunday before the week
  registrationReminderTime: '20:00', // Sunday
  weeklyReportTime: '08:30', // Monday
  checkInOpensBeforeMinutes: 15,
  lateAfterMinutes: 5,
  noCheckInAlertMinutes: 10,
  endReminderBeforeMinutes: 5,
  secondCheckOutReminderMinutes: 30,
  autoCloseAfterMinutes: 60,
  earlyCheckOutToleranceMinutes: 10,
  autoApproveValidClaims: true,
  requireCrispNoteOnCheckOut: true,
  lateCancelHours: 48,
  notifyManagerOnCancel: true,
  takeoverMinHours: 2,
  uncoveredDeadlineHours: 2,
  slowReplyMinutes: 5,
  verySlowReplyMinutes: 20,
} as const;
