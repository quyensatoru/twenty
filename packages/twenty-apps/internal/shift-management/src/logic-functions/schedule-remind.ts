import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { SHIFT_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_SCHEDULE_REMIND_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_SCHEDULE_REMIND_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type PlannedNotification } from '../types/planned-notification';
import { type ShiftRow } from '../types/shift-row';
import { computeWeekCoverage } from '../utils/compute-week-coverage.util';
import { isRealIsoDate } from '../utils/is-real-iso-date.util';
import {
  planEmptySlotsReminder,
  planNotSubmittedReminder,
  type ScheduleRemindMode,
} from '../utils/plan-schedule-notifications.util';
import { planVirtualFixedRows } from '../utils/plan-virtual-fixed-rows.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { addDaysToIsoDate } from '../utils/shift-calendar.util';
import { getTodayIct } from '../utils/shift-time.util';
import {
  getRegistrationDeadline,
  getRegistrationWeek,
  getWeekStart,
} from '../utils/shift-week-window.util';
import { listNotSubmittedMemberIds } from '../utils/summarize-schedule.util';
import { listUpcomingEmptySlots } from '../utils/summarize-tick-week.util';
import { type ApiClient } from '../types/api-client';
import { createAppClient } from './utils/create-app-client.util';
import { ensureWeekShifts } from './utils/ensure-week-shifts.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listActiveSpecialDays } from './utils/list-active-special-days.util';
import { listActiveTemplates } from './utils/list-active-templates.util';
import { listShiftMembers } from './utils/list-shift-members.util';
import { listShiftsInRange } from './utils/list-shifts-in-range.util';
import { listWeekSubmissions } from './utils/list-week-submissions.util';
import { notify } from './utils/notify.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type RemindBody = { mode?: unknown; weekStart?: unknown };

type RemindPlan =
  | { ok: true; notification: PlannedNotification; weekStart: string }
  | { ok: false; error: string };

const LAST_DAY_OFFSET = 6;
const REMIND_MODES: readonly ScheduleRemindMode[] = [
  'EMPTY_SLOTS',
  'NOT_SUBMITTED',
];

const isRemindMode = (value: unknown): value is ScheduleRemindMode =>
  REMIND_MODES.includes(value as ScheduleRemindMode);

const planEmptySlots = async ({
  client,
  weekStart,
  actorMemberId,
  now,
}: {
  client: ApiClient;
  weekStart: unknown;
  actorMemberId: string;
  now: Date;
}): Promise<RemindPlan> => {
  if (!isRealIsoDate(weekStart) || getWeekStart(weekStart) !== weekStart) {
    return { ok: false, error: 'weekStart must be a Monday (YYYY-MM-DD).' };
  }

  const registrationWeek = getRegistrationWeek(now);

  // Without its fixed rows a week would read as entirely empty.
  if (
    weekStart >= getWeekStart(getTodayIct(now)) &&
    weekStart <= registrationWeek
  ) {
    await ensureWeekShifts(client, weekStart, now);
  }

  const [templates, rows, members, holidays] = await Promise.all([
    listActiveTemplates(client),
    listShiftsInRange<ShiftRow>({
      client,
      fromDate: weekStart,
      toDate: addDaysToIsoDate(weekStart, LAST_DAY_OFFSET),
      selection: SHIFT_SELECTION,
    }),
    listShiftMembers(client),
    listActiveSpecialDays(client),
  ]);
  // A week past the registration week has no fixed rows yet; plan them so its
  // fixed slots are not posted as empty.
  const plannedRows = planVirtualFixedRows({
    weekStarts: [weekStart],
    registrationWeek,
    templates,
    members,
    holidays,
    rows,
    now,
  });
  const emptySlots = listUpcomingEmptySlots({
    coverage: computeWeekCoverage({
      weekStart,
      templates,
      shifts: [...rows, ...plannedRows],
      now,
    }),
    templates,
  });

  if (emptySlots.length === 0) {
    return { ok: false, error: 'No required shift is open in this week.' };
  }

  return {
    ok: true,
    weekStart,
    notification: planEmptySlotsReminder({
      weekStart,
      emptySlots,
      isRegistrationWeek: weekStart === registrationWeek,
      actorMemberId,
      now,
    }),
  };
};

const planNotSubmitted = async ({
  client,
  actorMemberId,
  now,
}: {
  client: ApiClient;
  actorMemberId: string;
  now: Date;
}): Promise<RemindPlan> => {
  const weekStart = getRegistrationWeek(now);
  const [settings, members, submissions] = await Promise.all([
    readShiftSettings(client),
    listShiftMembers(client),
    listWeekSubmissions(client, weekStart),
  ]);
  const deadline = getRegistrationDeadline(
    weekStart,
    settings.registrationDeadlineTime,
  );

  if (now.getTime() > deadline.getTime()) {
    return { ok: false, error: 'Registration for this week is closed.' };
  }

  const { memberIds } = listNotSubmittedMemberIds({
    members,
    submissions,
    weekStart,
  });

  if (memberIds.length === 0) {
    return { ok: false, error: 'Every CS has submitted.' };
  }

  return {
    ok: true,
    weekStart,
    notification: planNotSubmittedReminder({
      weekStart,
      deadline: deadline.toISOString(),
      memberIds,
      actorMemberId,
      now,
    }),
  };
};

// The two manual reminders of the schedule: "Nhắc team nhận ca" posts the
// week's open required slots to the CTV group, "Nhắc qua Mattermost" messages
// every CS who has not submitted next week. Repeats are allowed; the dedupe
// key carries the ICT minute, so a double click sends once.
const handler = async (
  event: RoutePayload<RemindBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'MANAGE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};

    if (!isRemindMode(body.mode)) {
      return {
        success: false,
        error: 'mode must be EMPTY_SLOTS or NOT_SUBMITTED.',
      };
    }

    const client = createAppClient();
    const now = new Date();
    const actorMemberId = access.workspaceMemberId;
    const plan =
      body.mode === 'EMPTY_SLOTS'
        ? await planEmptySlots({
            client,
            weekStart: body.weekStart,
            actorMemberId,
            now,
          })
        : await planNotSubmitted({ client, actorMemberId, now });

    if (!plan.ok) {
      return { success: false, error: plan.error };
    }

    const written = await notify(client, plan.notification);

    await writeActivityLog(client, {
      actorMemberId,
      action: 'SCHEDULE_REMIND',
      entity: 'shiftNotification',
      entityId: plan.notification.dedupeKey,
      summary: `Sent the ${body.mode} reminder for week ${plan.weekStart}`,
      newValue: {
        mode: body.mode,
        recipients: plan.notification.recipients,
        sentCount: written.length,
      },
    });

    return {
      success: true,
      mode: body.mode,
      weekStart: plan.weekStart,
      sentCount: written.length,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_SCHEDULE_REMIND_LOGIC_FUNCTION_UID,
  name: 'cs-shift-schedule-remind',
  description:
    'Route: a manager reminds the CTV group of open required slots, or each CS who has not submitted next week.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_SCHEDULE_REMIND_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
