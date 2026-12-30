import { REGISTRATION_DIGEST_TIME } from '../constants/registration-digest-time';
import { TIMESHEET_CONFIRM_DEADLINE_DAY } from '../constants/timesheet-confirm-deadline-day';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { type ShiftWeekSubmissionRow } from '../types/shift-week-submission-row';
import {
  addDaysToIsoDate,
  getIctMonthValue,
  getWeekdayIndex,
} from './shift-calendar.util';
import { getShiftStartUtcMillis, getTodayIct } from './shift-time.util';
import {
  type NotificationRecipients,
  planNotification,
} from './plan-notification.util';
import { getRegistrationDeadline } from './shift-week-window.util';
import { getPreviousIctMonth } from './timesheet-month.util';

const MILLISECONDS_PER_MINUTE = 60_000;
const MILLISECONDS_PER_HOUR = 3_600_000;
const DAYS_PER_WEEK = 7;
const MONDAY_INDEX = 0;
const SUNDAY_INDEX = 6;
const START_OF_DAY = '00:00';
// How long after its time a missed digest or report is still worth sending.
const DIGEST_CATCH_UP_HOURS = 12;
// How long after an auto-close a notice that failed to go out is still sent.
export const AUTO_CLOSE_NOTICE_RECOVERY_HOURS = 24;

export type TickShift = Pick<
  ShiftRow,
  | 'id'
  | 'name'
  | 'date'
  | 'status'
  | 'memberId'
  | 'templateCode'
  | 'templateName'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'endsAt'
  | 'checkInAt'
  | 'checkOutAt'
  | 'needsCover'
  | 'autoClosedAt'
>;

export type TickSettings = Pick<
  ShiftSettings,
  | 'checkInOpensBeforeMinutes'
  | 'noCheckInAlertMinutes'
  | 'endReminderBeforeMinutes'
  | 'secondCheckOutReminderMinutes'
  | 'autoCloseAfterMinutes'
  | 'uncoveredDeadlineHours'
  | 'registrationReminderTime'
  | 'registrationDeadlineTime'
  | 'weeklyReportTime'
>;

export type ShiftTickActionType =
  | 'AUTO_CLOSE'
  | 'MARK_ABSENT'
  | 'MARK_UNFILLED'
  | 'ALERT_PENDING_LEAVE'
  | 'ALERT_NO_CHECK_IN'
  | 'REMIND_CHECK_IN'
  | 'REMIND_END'
  | 'REMIND_CHECK_OUT_AGAIN';

export type ShiftTickAction = {
  type: ShiftTickActionType;
  dedupeKey: string;
  shift: TickShift;
  // False when the row already carries the change and only its notice is
  // still owed (a send that failed after the write).
  needsWrite: boolean;
};

export type ScheduledTickAction =
  | {
      type: 'REMIND_REGISTRATION';
      dedupeKey: string;
      weekStart: string;
      memberId: string;
    }
  | { type: 'REGISTRATION_DIGEST'; dedupeKey: string; weekStart: string }
  | { type: 'WEEKLY_REPORT'; dedupeKey: string; weekStart: string }
  | { type: 'GENERATE_WEEK'; dedupeKey: string; weekStart: string }
  | { type: 'COMPUTE_MONTH'; dedupeKey: string; month: string };

export type TickAction = ShiftTickAction | ScheduledTickAction;

type TickMember = Pick<ShiftMemberRow, 'memberId' | 'memberRole' | 'isActive'>;

export type NoticeGroup = {
  audience: 'MEMBER' | 'MANAGERS';
  recipients: NotificationRecipients;
  includeCtvGroup: boolean;
};

// Attendance first, then the shift notifications, then the weekly messages,
// then the heavy jobs, so a tick that runs out of time drops the least urgent.
const TICK_ACTION_PRIORITY: readonly TickAction['type'][] = [
  'AUTO_CLOSE',
  'MARK_ABSENT',
  'MARK_UNFILLED',
  'ALERT_PENDING_LEAVE',
  'ALERT_NO_CHECK_IN',
  'REMIND_CHECK_IN',
  'REMIND_END',
  'REMIND_CHECK_OUT_AGAIN',
  'REMIND_REGISTRATION',
  'REGISTRATION_DIGEST',
  'WEEKLY_REPORT',
  'GENERATE_WEEK',
  'COMPUTE_MONTH',
];

export const isShiftTickAction = (
  action: TickAction,
): action is ShiftTickAction => 'shift' in action;

const minutesToMilliseconds = (minutes: number): number =>
  minutes * MILLISECONDS_PER_MINUTE;

// The holder's id is part of the key, so a row that changed hands (a swap)
// still reminds its new holder.
const buildShiftKey = (prefix: string, shift: TickShift): string =>
  shift.memberId === null
    ? `${prefix}:${shift.id}`
    : `${prefix}:${shift.id}:${shift.memberId}`;

// Who hears about an action; one notify call per group.
const getNoticeGroups = (action: TickAction): NoticeGroup[] => {
  const member = (memberId: string | null): NoticeGroup[] =>
    memberId === null
      ? []
      : [
          {
            audience: 'MEMBER',
            recipients: [memberId],
            includeCtvGroup: false,
          },
        ];
  const managers = (includeCtvGroup: boolean): NoticeGroup[] => [
    { audience: 'MANAGERS', recipients: 'MANAGERS', includeCtvGroup },
  ];

  switch (action.type) {
    case 'REMIND_CHECK_IN':
    case 'REMIND_END':
    case 'REMIND_CHECK_OUT_AGAIN':
      return member(action.shift.memberId);
    case 'ALERT_NO_CHECK_IN':
    case 'AUTO_CLOSE':
      return [...member(action.shift.memberId), ...managers(false)];
    case 'MARK_UNFILLED':
    case 'ALERT_PENDING_LEAVE':
    case 'WEEKLY_REPORT':
      return managers(false);
    case 'REMIND_REGISTRATION':
      return member(action.memberId);
    case 'REGISTRATION_DIGEST':
      return managers(true);
    case 'MARK_ABSENT':
    case 'GENERATE_WEEK':
    case 'COMPUTE_MONTH':
      return [];
  }
};

// The groups that still have a recipient without a stored row. An action is
// done only when every group is complete, so a send that failed for one group
// is retried for that group alone.
export const listPendingNoticeGroups = ({
  action,
  members,
  existingKeys,
}: {
  action: TickAction;
  members: TickMember[];
  existingKeys: readonly string[];
}): NoticeGroup[] =>
  getNoticeGroups(action).filter(
    (group) =>
      planNotification({
        recipients: group.recipients,
        includeCtvGroup: group.includeCtvGroup,
        actorMemberId: null,
        members,
        dedupeKey: action.dedupeKey,
        existingKeys,
      }).rows.length > 0,
  );

// What a row is due for at `now`, keys unchecked. A reminder fires only inside
// its window; a state change fires any time after. A row the tick already
// changed comes back notice-only while that notice may be owed;
// `isMarkedUnfilled`: the tick, not a member leaving, made it UNFILLED.
export const findDueShiftActions = ({
  shift,
  now,
  settings,
  isMarkedUnfilled,
}: {
  shift: TickShift;
  now: Date;
  settings: TickSettings;
  isMarkedUnfilled: boolean;
}): ShiftTickAction[] => {
  if (shift.startsAt === null || shift.endsAt === null) {
    return [];
  }

  const nowMilliseconds = now.getTime();
  const startMilliseconds = Date.parse(shift.startsAt);
  const endMilliseconds = Date.parse(shift.endsAt);
  const isWithin = (from: number, until: number): boolean =>
    nowMilliseconds >= from && nowMilliseconds < until;
  const actions: ShiftTickAction[] = [];
  const add = (
    type: ShiftTickActionType,
    dedupeKey: string,
    needsWrite: boolean,
  ) => actions.push({ type, dedupeKey, shift, needsWrite });

  const coverDeadline =
    startMilliseconds - settings.uncoveredDeadlineHours * MILLISECONDS_PER_HOUR;
  const isWaitingForCover =
    shift.status === 'OPEN' ||
    (shift.status === 'UPCOMING' &&
      shift.needsCover &&
      shift.memberId === null);
  // A holder whose leave is still undecided keeps the row (and its reminders)
  // until a manager decides: unfilling it would make the leave unapprovable.
  const isUndecidedLeave =
    shift.status === 'UPCOMING' && shift.needsCover && shift.memberId !== null;

  if (
    isUndecidedLeave &&
    shift.checkInAt === null &&
    isWithin(coverDeadline, endMilliseconds)
  ) {
    add('ALERT_PENDING_LEAVE', `pending-leave:${shift.id}`, false);
  }

  if (isWaitingForCover) {
    if (nowMilliseconds >= coverDeadline) {
      add('MARK_UNFILLED', `unfilled:${shift.id}`, true);
    }
  } else if (
    shift.memberId !== null &&
    shift.status === 'UPCOMING' &&
    shift.checkInAt === null
  ) {
    const alertAt =
      startMilliseconds + minutesToMilliseconds(settings.noCheckInAlertMinutes);
    const remindAt =
      startMilliseconds -
      minutesToMilliseconds(settings.checkInOpensBeforeMinutes);

    if (nowMilliseconds >= endMilliseconds) {
      add('MARK_ABSENT', `absent:${shift.id}`, true);
    } else if (isWithin(alertAt, endMilliseconds)) {
      add('ALERT_NO_CHECK_IN', buildShiftKey('no-check-in', shift), false);
    } else if (isWithin(remindAt, startMilliseconds)) {
      add('REMIND_CHECK_IN', buildShiftKey('check-in-reminder', shift), false);
    }
  } else if (
    shift.memberId !== null &&
    shift.status === 'IN_PROGRESS' &&
    shift.checkOutAt === null
  ) {
    const closeAt =
      endMilliseconds + minutesToMilliseconds(settings.autoCloseAfterMinutes);
    const secondReminderAt =
      endMilliseconds +
      minutesToMilliseconds(settings.secondCheckOutReminderMinutes);
    const endReminderAt =
      endMilliseconds -
      minutesToMilliseconds(settings.endReminderBeforeMinutes);

    if (nowMilliseconds >= closeAt) {
      add('AUTO_CLOSE', `autoclose:${shift.id}`, true);
    } else if (isWithin(secondReminderAt, closeAt)) {
      add(
        'REMIND_CHECK_OUT_AGAIN',
        buildShiftKey('check-out-reminder', shift),
        false,
      );
    } else if (isWithin(endReminderAt, endMilliseconds)) {
      add('REMIND_END', buildShiftKey('end-reminder', shift), false);
    }
  } else if (
    shift.status === 'AUTO_CLOSED' &&
    shift.autoClosedAt !== null &&
    nowMilliseconds <
      Date.parse(shift.autoClosedAt) +
        AUTO_CLOSE_NOTICE_RECOVERY_HOURS * MILLISECONDS_PER_HOUR
  ) {
    add('AUTO_CLOSE', `autoclose:${shift.id}`, false);
  } else if (
    shift.status === 'UNFILLED' &&
    isMarkedUnfilled &&
    nowMilliseconds < endMilliseconds
  ) {
    add('MARK_UNFILLED', `unfilled:${shift.id}`, false);
  }

  return actions;
};

// The latest moment at or before `now` that falls on `weekdayIndex` at `time`
// (ICT), so a tick that resumes after the moment still finds it.
const findLatestWeeklyOccurrence = ({
  now,
  weekdayIndex,
  time,
}: {
  now: Date;
  weekdayIndex: number;
  time: string;
}): { date: string; at: number } => {
  const today = getTodayIct(now);
  const daysBack =
    (getWeekdayIndex(today) - weekdayIndex + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  const date = addDaysToIsoDate(today, -daysBack);
  const at = getShiftStartUtcMillis(date, time);

  if (at <= now.getTime()) {
    return { date, at };
  }

  const previousDate = addDaysToIsoDate(date, -DAYS_PER_WEEK);

  return { date: previousDate, at: getShiftStartUtcMillis(previousDate, time) };
};

const planScheduledActions = ({
  now,
  settings,
  submissions,
  members,
}: {
  now: Date;
  settings: TickSettings;
  submissions: Pick<ShiftWeekSubmissionRow, 'weekStart' | 'memberId'>[];
  members: TickMember[];
}): ScheduledTickAction[] => {
  const nowMilliseconds = now.getTime();
  const actions: ScheduledTickAction[] = [];

  // Sunday reminder: until the registration deadline it reminds about.
  const reminder = findLatestWeeklyOccurrence({
    now,
    weekdayIndex: SUNDAY_INDEX,
    time: settings.registrationReminderTime,
  });
  const reminderWeekStart = addDaysToIsoDate(reminder.date, 1);
  const reminderDeadline = getRegistrationDeadline(
    reminderWeekStart,
    settings.registrationDeadlineTime,
  );

  if (nowMilliseconds < reminderDeadline.getTime()) {
    const submittedMemberIds = new Set(
      submissions.flatMap((submission) =>
        submission.weekStart === reminderWeekStart &&
        submission.memberId !== null
          ? [submission.memberId]
          : [],
      ),
    );

    for (const member of members) {
      if (
        !member.isActive ||
        member.memberRole !== 'CS' ||
        member.memberId === null ||
        submittedMemberIds.has(member.memberId)
      ) {
        continue;
      }

      actions.push({
        type: 'REMIND_REGISTRATION',
        dedupeKey: `registration-reminder:${reminderWeekStart}:${member.memberId}`,
        weekStart: reminderWeekStart,
        memberId: member.memberId,
      });
    }
  }

  const digestCatchUp = DIGEST_CATCH_UP_HOURS * MILLISECONDS_PER_HOUR;
  const digest = findLatestWeeklyOccurrence({
    now,
    weekdayIndex: SUNDAY_INDEX,
    time: REGISTRATION_DIGEST_TIME,
  });

  if (nowMilliseconds < digest.at + digestCatchUp) {
    const weekStart = addDaysToIsoDate(digest.date, 1);

    actions.push({
      type: 'REGISTRATION_DIGEST',
      dedupeKey: `digest:${weekStart}`,
      weekStart,
    });
  }

  const report = findLatestWeeklyOccurrence({
    now,
    weekdayIndex: MONDAY_INDEX,
    time: settings.weeklyReportTime,
  });

  if (nowMilliseconds < report.at + digestCatchUp) {
    actions.push({
      type: 'WEEKLY_REPORT',
      dedupeKey: `weekly-report:${report.date}`,
      weekStart: report.date,
    });
  }

  // Monday 00:00 opens next week's registration. The window is the whole
  // week: generating twice is harmless and the registration screen needs it.
  const monday = findLatestWeeklyOccurrence({
    now,
    weekdayIndex: MONDAY_INDEX,
    time: START_OF_DAY,
  });
  const nextWeekStart = addDaysToIsoDate(monday.date, DAYS_PER_WEEK);

  actions.push({
    type: 'GENERATE_WEEK',
    dedupeKey: `generate-week:${nextWeekStart}`,
    weekStart: nextWeekStart,
  });

  // Day 1 sums up last month once the month's last evening shift has been
  // auto-closed (spec 9 says 00:00; the 24:00 shift closes after it). It can
  // still catch up while the members have time to confirm (day 3).
  const monthStartDate = `${getIctMonthValue(now)}-01`;
  const computeAt =
    getShiftStartUtcMillis(monthStartDate, START_OF_DAY) +
    minutesToMilliseconds(settings.autoCloseAfterMinutes) +
    MILLISECONDS_PER_HOUR;
  const confirmDeadlineEnd = getShiftStartUtcMillis(
    addDaysToIsoDate(monthStartDate, TIMESHEET_CONFIRM_DEADLINE_DAY),
    START_OF_DAY,
  );

  if (nowMilliseconds >= computeAt && nowMilliseconds < confirmDeadlineEnd) {
    const month = getPreviousIctMonth(now);

    actions.push({
      type: 'COMPUTE_MONTH',
      dedupeKey: `compute-month:${month}`,
      month,
    });
  }

  return actions;
};

const stripRecipientSuffix = (storedKey: string): string =>
  storedKey.slice(0, storedKey.lastIndexOf(':'));

// Everything the minute tick should do now. `existingKeys` are the stored
// notification keys (`<key>:<recipient>`) and the finished job keys, so a rerun
// or a second worker plans nothing twice. A state change is planned until its
// first notice row exists (the write comes before the send); every notice is
// planned until each of its groups is complete.
export const planTickActions = ({
  now,
  settings,
  shifts,
  submissions,
  members,
  existingKeys,
  markedUnfilledShiftIds = [],
}: {
  now: Date;
  settings: TickSettings;
  shifts: TickShift[];
  submissions: Pick<ShiftWeekSubmissionRow, 'weekStart' | 'memberId'>[];
  members: TickMember[];
  existingKeys: readonly string[];
  // UNFILLED rows the tick itself marked, read from its activity log.
  markedUnfilledShiftIds?: readonly string[];
}): TickAction[] => {
  const storedKeys = new Set(existingKeys);
  const sentBaseKeys = new Set(existingKeys.map(stripRecipientSuffix));
  const markedUnfilled = new Set(markedUnfilledShiftIds);
  const hasPendingNotice = (action: TickAction): boolean =>
    listPendingNoticeGroups({ action, members, existingKeys }).length > 0;
  const isStillToDo = (action: TickAction): boolean => {
    if (action.type === 'GENERATE_WEEK' || action.type === 'COMPUTE_MONTH') {
      return !storedKeys.has(action.dedupeKey);
    }

    if (isShiftTickAction(action) && action.needsWrite) {
      return !sentBaseKeys.has(action.dedupeKey);
    }

    return hasPendingNotice(action);
  };
  const actions: TickAction[] = [
    ...shifts.flatMap((shift) =>
      findDueShiftActions({
        shift,
        now,
        settings,
        isMarkedUnfilled: markedUnfilled.has(shift.id),
      }),
    ),
    ...planScheduledActions({ now, settings, submissions, members }),
  ].filter(isStillToDo);

  return actions.sort(
    (left, right) =>
      TICK_ACTION_PRIORITY.indexOf(left.type) -
      TICK_ACTION_PRIORITY.indexOf(right.type),
  );
};
