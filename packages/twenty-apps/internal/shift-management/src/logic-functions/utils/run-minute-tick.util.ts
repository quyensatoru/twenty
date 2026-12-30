import {
  TICK_ATTENDANCE_LOOKBACK_DAYS,
  TICK_KEY_LOOKUP_BATCH_SIZE,
} from '../../constants/query-limits';
import {
  CRISP_RESPONSE_WAIT_SELECTION,
  SHIFT_REGISTRATION_SELECTION,
  SHIFT_WEEK_SUBMISSION_SELECTION,
} from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { type RegistrationShiftRow } from '../../types/registration-shift-row';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import { type ShiftSettings } from '../../types/shift-settings';
import { type ShiftWeekSubmissionRow } from '../../types/shift-week-submission-row';
import {
  buildRegistrationDigest,
  buildRegistrationReminder,
  buildShiftTickNotification,
  buildWeeklyReport,
  type TickNotificationText,
} from '../../utils/build-tick-notification.util';
import { readWaitLevelByNow } from '../../utils/compute-response-waits.util';
import { computeWeekCoverage } from '../../utils/compute-week-coverage.util';
import {
  AUTO_CLOSE_NOTICE_RECOVERY_HOURS,
  findDueShiftActions,
  isShiftTickAction,
  listPendingNoticeGroups,
  type NoticeGroup,
  planTickActions,
  type ScheduledTickAction,
  type ShiftTickAction,
  type ShiftTickActionType,
  type TickAction,
  type TickShift,
} from '../../utils/plan-tick-actions.util';
import { readErrorMessage } from '../../utils/read-error-message.util';
import { addDaysToIsoDate } from '../../utils/shift-calendar.util';
import { getShiftStartUtcMillis } from '../../utils/shift-time.util';
import { getRegistrationWeek } from '../../utils/shift-week-window.util';
import {
  countSlowRepliesByMember,
  listMembersUnderMinimum,
  listUpcomingEmptySlots,
} from '../../utils/summarize-tick-week.util';
import { getMonthOfIctDate } from '../../utils/timesheet-month.util';
import { ensureWeekShifts } from './ensure-week-shifts.util';
import { fetchMemberNames } from './fetch-member-names.util';
import { fetchShift } from './fetch-shift.util';
import { isMonthLocked } from './is-month-locked.util';
import { listActiveTemplates } from './list-active-templates.util';
import { listAllPages } from './list-all-pages.util';
import { listShiftMembers } from './list-shift-members.util';
import { listShiftsInRange } from './list-shifts-in-range.util';
import { notify } from './notify.util';
import { readShiftSettings } from './read-shift-settings.util';
import { runMonthlyCompute } from './run-monthly-compute.util';
import { sendWaitAlerts } from './send-wait-alerts.util';
import { updateShift } from './update-shift.util';
import { writeActivityLog } from './write-activity-log.util';

const MILLISECONDS_PER_MINUTE = 60_000;
const MILLISECONDS_PER_HOUR = 3_600_000;
const MILLISECONDS_PER_DAY = 86_400_000;
const LAST_DAY_OFFSET = 6;
// The cron allows 55s; stop starting new work with room for the last one.
export const TICK_TIME_BUDGET_MILLISECONDS = 40_000;

// Jobs without a notification of their own leave this activity-log row as
// their dedupe key.
const TICK_JOB_LOG_ACTION = 'TICK_JOB';
const JOB_ACTION_TYPES: readonly TickAction['type'][] = [
  'GENERATE_WEEK',
  'COMPUTE_MONTH',
];
// Settled by the row's own status; nothing stores their key.
const STATE_ONLY_ACTION_TYPES: readonly TickAction['type'][] = ['MARK_ABSENT'];

const TICK_SHIFT_SELECTION = {
  id: true,
  name: true,
  date: true,
  status: true,
  memberId: true,
  templateCode: true,
  templateName: true,
  startTime: true,
  endTime: true,
  startsAt: true,
  endsAt: true,
  checkInAt: true,
  checkOutAt: true,
  needsCover: true,
  autoClosedAt: true,
} as const;

const STATE_PATCH_BUILDERS: Partial<
  Record<ShiftTickActionType, (now: Date) => Record<string, unknown>>
> = {
  AUTO_CLOSE: (now) => ({
    status: 'AUTO_CLOSED',
    workingMinutes: 0,
    autoClosedAt: now.toISOString(),
  }),
  MARK_ABSENT: () => ({
    status: 'ABSENT',
    workingMinutes: 0,
    checkInLateMinutes: null,
  }),
  MARK_UNFILLED: () => ({ status: 'UNFILLED', memberId: null }),
};

export type MinuteTickResult = {
  planned: number;
  done: number;
  skipped: number;
  waitAlerts: number;
  stoppedEarly: boolean;
  errors: string[];
};

// Rows that can still need the tick: not settled, or closed / emptied by it
// and maybe owed a notice; starting soon enough to be reminded or uncovered,
// started recently enough to be settled. Legacy rows have no startsAt.
const listTickShifts = (
  client: ApiClient,
  now: Date,
  settings: ShiftSettings,
): Promise<TickShift[]> => {
  const leadMilliseconds = Math.max(
    settings.checkInOpensBeforeMinutes * MILLISECONDS_PER_MINUTE,
    settings.uncoveredDeadlineHours * MILLISECONDS_PER_HOUR,
  );

  return listAllPages<TickShift>({
    client,
    queryName: 'shifts',
    filter: {
      and: [
        {
          or: [
            { status: { in: ['UPCOMING', 'IN_PROGRESS', 'OPEN'] } },
            {
              and: [
                { status: { eq: 'AUTO_CLOSED' } },
                {
                  autoClosedAt: {
                    gte: new Date(
                      now.getTime() -
                        AUTO_CLOSE_NOTICE_RECOVERY_HOURS *
                          MILLISECONDS_PER_HOUR,
                    ).toISOString(),
                  },
                },
              ],
            },
            {
              and: [
                { status: { eq: 'UNFILLED' } },
                { endsAt: { gt: now.toISOString() } },
              ],
            },
          ],
        },
        {
          startsAt: {
            lte: new Date(now.getTime() + leadMilliseconds).toISOString(),
          },
        },
        {
          startsAt: {
            gte: new Date(
              now.getTime() -
                TICK_ATTENDANCE_LOOKBACK_DAYS * MILLISECONDS_PER_DAY,
            ).toISOString(),
          },
        },
      ],
    },
    orderBy: [{ startsAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: TICK_SHIFT_SELECTION,
  });
};

const listWeekSubmissions = (
  client: ApiClient,
  weekStart: string,
): Promise<ShiftWeekSubmissionRow[]> =>
  listAllPages<ShiftWeekSubmissionRow>({
    client,
    queryName: 'shiftWeekSubmissions',
    filter: { weekStart: { eq: weekStart } },
    orderBy: [{ id: 'AscNullsLast' }],
    selection: SHIFT_WEEK_SUBMISSION_SELECTION,
  });

const chunk = <TItem>(items: TItem[], size: number): TItem[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_unused, index) =>
    items.slice(index * size, (index + 1) * size),
  );

// The stored rows of these keys, one per recipient as `<key>:<recipient>`.
const listSentNotificationKeys = async (
  client: ApiClient,
  dedupeKeys: string[],
): Promise<string[]> => {
  const found: string[] = [];

  for (const keys of chunk(dedupeKeys, TICK_KEY_LOOKUP_BATCH_SIZE)) {
    const rows = await listAllPages<{ dedupeKey: string | null }>({
      client,
      queryName: 'shiftNotifications',
      filter: {
        or: keys.map((key) => ({ dedupeKey: { startsWith: `${key}:` } })),
      },
      orderBy: [{ id: 'AscNullsLast' }],
      selection: { id: true, dedupeKey: true },
    });

    for (const { dedupeKey } of rows) {
      if (dedupeKey !== null) {
        found.push(dedupeKey);
      }
    }
  }

  return found;
};

const listLoggedEntityIds = async (
  client: ApiClient,
  action: string,
  entityIds: string[],
): Promise<string[]> => {
  if (entityIds.length === 0) {
    return [];
  }

  const rows = await listAllPages<{ entityId: string | null }>({
    client,
    queryName: 'shiftActivityLogs',
    filter: {
      and: [{ action: { eq: action } }, { entityId: { in: entityIds } }],
    },
    orderBy: [{ id: 'AscNullsLast' }],
    selection: { id: true, entityId: true },
  });

  return rows.flatMap(({ entityId }) => (entityId === null ? [] : [entityId]));
};

const listExistingKeys = async (
  client: ApiClient,
  candidates: TickAction[],
): Promise<string[]> => {
  const jobKeys: string[] = [];
  const notificationKeys: string[] = [];

  for (const action of candidates) {
    if (JOB_ACTION_TYPES.includes(action.type)) {
      jobKeys.push(action.dedupeKey);
    } else if (!STATE_ONLY_ACTION_TYPES.includes(action.type)) {
      notificationKeys.push(action.dedupeKey);
    }
  }

  const [sentKeys, finishedKeys] = await Promise.all([
    listSentNotificationKeys(client, notificationKeys),
    listLoggedEntityIds(client, TICK_JOB_LOG_ACTION, jobKeys),
  ]);

  return [...sentKeys, ...finishedKeys];
};

const listWeekRows = (
  client: ApiClient,
  weekStart: string,
): Promise<RegistrationShiftRow[]> =>
  listShiftsInRange<RegistrationShiftRow>({
    client,
    fromDate: weekStart,
    toDate: addDaysToIsoDate(weekStart, LAST_DAY_OFFSET),
    selection: { ...SHIFT_REGISTRATION_SELECTION },
  });

const listSlowWaits = (
  client: ApiClient,
  fromWeekStart: string,
  toWeekStart: string,
): Promise<CrispResponseWaitRow[]> =>
  listAllPages<CrispResponseWaitRow>({
    client,
    queryName: 'crispResponseWaits',
    filter: {
      and: [
        {
          customerMessageAt: {
            gte: new Date(
              getShiftStartUtcMillis(fromWeekStart, '00:00'),
            ).toISOString(),
          },
        },
        {
          customerMessageAt: {
            lt: new Date(
              getShiftStartUtcMillis(toWeekStart, '00:00'),
            ).toISOString(),
          },
        },
        { level: { in: ['SLOW', 'VERY_SLOW', 'PENDING'] } },
        { ignoredAt: { is: 'NULL' } },
      ],
    },
    orderBy: [{ customerMessageAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: CRISP_RESPONSE_WAIT_SELECTION,
  });

const markJobDone = (
  client: ApiClient,
  dedupeKey: string,
  summary: string,
): Promise<void> =>
  writeActivityLog(client, {
    actorMemberId: null,
    action: TICK_JOB_LOG_ACTION,
    entity: 'tickJob',
    entityId: dedupeKey,
    summary,
  });

type TickContext = {
  client: ApiClient;
  now: Date;
  settings: ShiftSettings;
  members: ShiftMemberRow[];
  existingKeys: string[];
  memberNameById: Map<string, string | null>;
  isLocked: (month: string) => Promise<boolean>;
};

// Every group still missing a row is tried, even after one fails, and the
// first failure is thrown at the end; the groups that failed stay pending and
// the next tick plans the action again for them alone.
const sendNotices = async (
  context: TickContext,
  action: TickAction,
  textByAudience: Record<NoticeGroup['audience'], TickNotificationText | null>,
): Promise<void> => {
  const failures: unknown[] = [];

  for (const group of listPendingNoticeGroups({
    action,
    members: context.members,
    existingKeys: context.existingKeys,
  })) {
    const text = textByAudience[group.audience];

    if (text === null) {
      continue;
    }

    try {
      await notify(context.client, {
        ...text,
        recipients: group.recipients,
        includeCtvGroup: group.includeCtvGroup,
        dedupeKey: action.dedupeKey,
        actorMemberId: null,
      });
    } catch (error) {
      failures.push(error);
    }
  }

  if (failures.length > 0) {
    throw failures[0];
  }
};

// The row is re-read just before the write, so a check-out or an approval a
// second ago wins; null means the action is no longer due.
const applyStateChange = async (
  context: TickContext,
  action: ShiftTickAction,
): Promise<TickShift | null> => {
  const buildPatch = STATE_PATCH_BUILDERS[action.type];

  if (buildPatch === undefined || !action.needsWrite) {
    return action.shift;
  }

  const { client, now, settings } = context;
  const fresh = await fetchShift(client, action.shift.id);
  const isStillDue =
    fresh !== null &&
    findDueShiftActions({
      shift: fresh,
      now,
      settings,
      isMarkedUnfilled: false,
    }).some((due) => due.type === action.type && due.needsWrite);

  // Edge 21: a locked month's rows stay as the manager locked them.
  if (!isStillDue || (await context.isLocked(getMonthOfIctDate(fresh.date)))) {
    return null;
  }

  const patch = buildPatch(now);

  await updateShift(client, fresh.id, patch);
  await writeActivityLog(client, {
    actorMemberId: null,
    action: action.type,
    entity: 'shift',
    entityId: fresh.id,
    summary: `Minute tick: ${action.type} on ${fresh.templateCode ?? fresh.name} ${fresh.date}`,
    oldValue: {
      status: fresh.status,
      memberId: fresh.memberId,
      workingMinutes: fresh.workingMinutes,
    },
    newValue: patch,
  });

  return fresh;
};

const runShiftAction = async (
  context: TickContext,
  action: ShiftTickAction,
): Promise<boolean> => {
  const shift = await applyStateChange(context, action);

  if (shift === null) {
    return false;
  }

  const { now, settings, memberNameById } = context;
  const { member, managers } = buildShiftTickNotification({
    action: { ...action, shift },
    memberName:
      shift.memberId === null
        ? null
        : (memberNameById.get(shift.memberId) ?? null),
    settings,
    now,
  });
  await sendNotices(
    context,
    { ...action, shift },
    { MEMBER: member, MANAGERS: managers },
  );

  return true;
};

const sendRegistrationDigest = async (
  context: TickContext,
  action: Extract<ScheduledTickAction, { type: 'REGISTRATION_DIGEST' }>,
): Promise<void> => {
  const { client, now, settings, members } = context;

  await ensureWeekShifts(client, action.weekStart, now);

  const [templates, rows] = await Promise.all([
    listActiveTemplates(client),
    listWeekRows(client, action.weekStart),
  ]);
  const underMinimum = listMembersUnderMinimum({
    members,
    rows,
    minWeeklyHours: settings.minWeeklyHours,
  });
  const nameById = await fetchMemberNames(
    client,
    underMinimum.map(({ memberId }) => memberId),
  );
  const text = buildRegistrationDigest({
    weekStart: action.weekStart,
    emptySlots: listUpcomingEmptySlots({
      coverage: computeWeekCoverage({
        weekStart: action.weekStart,
        templates,
        shifts: rows,
        now,
      }),
      templates,
    }),
    membersUnderMinimum: underMinimum.map(({ memberId, minutes }) => ({
      name: nameById.get(memberId) ?? null,
      minutes,
    })),
    minWeeklyHours: settings.minWeeklyHours,
  });

  await sendNotices(context, action, { MEMBER: null, MANAGERS: text });
};

const sendWeeklyReport = async (
  context: TickContext,
  action: Extract<ScheduledTickAction, { type: 'WEEKLY_REPORT' }>,
): Promise<void> => {
  const { client, now, settings } = context;
  const [templates, rows, waits] = await Promise.all([
    listActiveTemplates(client),
    listWeekRows(client, action.weekStart),
    listSlowWaits(
      client,
      addDaysToIsoDate(action.weekStart, -LAST_DAY_OFFSET - 1),
      action.weekStart,
    ),
  ]);
  const coverage = computeWeekCoverage({
    weekStart: action.weekStart,
    templates,
    shifts: rows,
    now,
  });
  const slowReplies = countSlowRepliesByMember(
    waits.map((wait) => readWaitLevelByNow(wait, now, settings)),
  );
  const nameById = await fetchMemberNames(
    client,
    slowReplies.map(({ memberId }) => memberId),
  );
  const text = buildWeeklyReport({
    weekStart: action.weekStart,
    filledSlots: coverage.filledSlots,
    requiredSlots: coverage.requiredSlots,
    emptyUpcomingCount: listUpcomingEmptySlots({ coverage, templates }).reduce(
      (total, slot) => total + slot.missingCount,
      0,
    ),
    slowReplies: slowReplies.map((counts) => ({
      ...counts,
      name: nameById.get(counts.memberId) ?? null,
    })),
  });

  await sendNotices(context, action, { MEMBER: null, MANAGERS: text });
};

const runScheduledAction = async (
  context: TickContext,
  action: ScheduledTickAction,
): Promise<void> => {
  const { client, now } = context;

  switch (action.type) {
    case 'REMIND_REGISTRATION':
      return sendNotices(context, action, {
        MEMBER: buildRegistrationReminder(action),
        MANAGERS: null,
      });
    case 'REGISTRATION_DIGEST':
      return sendRegistrationDigest(context, action);
    case 'WEEKLY_REPORT':
      return sendWeeklyReport(context, action);
    case 'GENERATE_WEEK': {
      const created = await ensureWeekShifts(client, action.weekStart, now);

      return markJobDone(
        client,
        action.dedupeKey,
        `Minute tick: opened week ${action.weekStart}, ${created.length} fixed shifts created`,
      );
    }
    case 'COMPUTE_MONTH': {
      const result = await runMonthlyCompute(client, action.month, now);

      return markJobDone(
        client,
        action.dedupeKey,
        `Minute tick: computed timesheet ${action.month} (created ${result.created}, updated ${result.updated}, locked ${result.skippedLocked})`,
      );
    }
  }
};

// One run of the minute tick: plan from the current rows, then act in
// priority order until the time budget runs out. A failing action is reported
// and the run goes on; what it left undone (an unwritten row, a recipient
// group without a stored row) is planned again by the next tick.
export const runMinuteTick = async (
  client: ApiClient,
  now: Date,
  readClock: () => number = Date.now,
): Promise<MinuteTickResult> => {
  const startedAt = readClock();
  const hasTimeLeft = () =>
    readClock() - startedAt < TICK_TIME_BUDGET_MILLISECONDS;
  const settings = await readShiftSettings(client);
  const [shifts, members, submissions] = await Promise.all([
    listTickShifts(client, now, settings),
    listShiftMembers(client),
    listWeekSubmissions(client, getRegistrationWeek(now)),
  ]);
  const markedUnfilledShiftIds = await listLoggedEntityIds(
    client,
    'MARK_UNFILLED',
    shifts.flatMap((shift) => (shift.status === 'UNFILLED' ? [shift.id] : [])),
  );
  const planInput = {
    now,
    settings,
    shifts,
    submissions,
    members,
    markedUnfilledShiftIds,
  };
  const existingKeys = await listExistingKeys(
    client,
    planTickActions({ ...planInput, existingKeys: [] }),
  );
  const actions = planTickActions({ ...planInput, existingKeys });
  const shiftActions = actions.filter(isShiftTickAction);
  const scheduledActions = actions.filter(
    (action): action is ScheduledTickAction => !isShiftTickAction(action),
  );
  const lockedByMonth = new Map<string, Promise<boolean>>();
  const context: TickContext = {
    client,
    now,
    settings,
    members,
    existingKeys,
    memberNameById: await fetchMemberNames(
      client,
      shiftActions.map(({ shift }) => shift.memberId),
    ),
    isLocked: (month) => {
      const cached = lockedByMonth.get(month) ?? isMonthLocked(client, month);

      lockedByMonth.set(month, cached);

      return cached;
    },
  };
  const result: MinuteTickResult = {
    planned: actions.length,
    done: 0,
    skipped: 0,
    waitAlerts: 0,
    stoppedEarly: false,
    errors: [],
  };
  const attempt = async (label: string, run: () => Promise<boolean>) => {
    try {
      if (await run()) {
        result.done += 1;
      } else {
        result.skipped += 1;
      }
    } catch (error) {
      result.errors.push(`${label}: ${readErrorMessage(error)}`);
    }
  };
  const steps: { label: string; run: () => Promise<boolean> }[] = [
    ...shiftActions.map((action) => ({
      label: action.dedupeKey,
      run: () => runShiftAction(context, action),
    })),
    {
      label: 'crisp-wait-alerts',
      run: async () => {
        result.waitAlerts = await sendWaitAlerts({ client, now, settings });

        return true;
      },
    },
    ...scheduledActions.map((action) => ({
      label: action.dedupeKey,
      run: async () => {
        await runScheduledAction(context, action);

        return true;
      },
    })),
  ];

  for (const step of steps) {
    if (!hasTimeLeft()) {
      result.stoppedEarly = true;
      break;
    }

    await attempt(step.label, step.run);
  }

  return result;
};
