import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import {
  CRISP_RESPONSE_WAIT_SELECTION,
  SHIFT_ATTENDANCE_SELECTION,
} from '../constants/record-selections';
import { CS_SHIFT_ATTENDANCE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_ATTENDANCE_LIST_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ApiClient } from '../types/api-client';
import {
  type AttendanceDetail,
  type AttendanceHistoryEntry,
  type AttendanceOverview,
  type AttendancePendingFix,
} from '../types/attendance-overview';
import { type AttendanceShiftRow } from '../types/attendance-shift-row';
import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import { type ShiftSettings } from '../types/shift-settings';
import {
  findLastCrispReplyAt,
  toAttendancePendingFix,
} from '../utils/build-attendance-pending-fix.util';
import {
  countAttendanceFilters,
  matchesAttendanceFilter,
} from '../utils/filter-attendance-rows.util';
import { mergeAttendanceHistory } from '../utils/merge-attendance-history.util';
import { readAttendanceQuery } from '../utils/read-attendance-query.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { addDaysToIsoDate } from '../utils/shift-calendar.util';
import { getTodayIct } from '../utils/shift-time.util';
import { listNextShifts, listOnDuty } from '../utils/summarize-schedule.util';
import { getMonthOfIctDate } from '../utils/timesheet-month.util';
import { toAttendanceRowViews } from '../utils/to-attendance-row-views.util';
import { checkAttendanceEditable } from '../utils/validate-attendance-edit.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { listAllPages } from './utils/list-all-pages.util';
import { listAllShiftTemplates } from './utils/list-all-shift-templates.util';
import { listAttendanceRows } from './utils/list-attendance-rows.util';
import { listScheduleRows } from './utils/list-schedule-rows.util';
import { listShiftMembers } from './utils/list-shift-members.util';
import { listShiftRequests } from './utils/list-shift-requests.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';

type QueryParameters = Record<string, string | undefined>;

type ActivityLogRow = Omit<AttendanceHistoryEntry, 'actorName'> & {
  entityId: string;
};

const ACTIVITY_LOG_SELECTION = {
  id: true,
  createdAt: true,
  action: true,
  entity: true,
  entityId: true,
  actorMemberId: true,
  oldValue: true,
  newValue: true,
} as const;

const listPendingFixes = async ({
  client,
  rows,
  settings,
  callerId,
  isManager,
}: {
  client: ApiClient;
  rows: AttendanceShiftRow[];
  settings: ShiftSettings;
  callerId: string;
  isManager: boolean;
}): Promise<AttendancePendingFix[]> => {
  if (rows.length === 0) {
    return [];
  }

  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const requests = await listShiftRequests(client, [
    { requestType: { eq: 'ATTENDANCE_FIX' } },
    { status: { eq: 'PENDING' } },
    { shiftId: { in: [...rowsById.keys()] } },
  ]);

  return requests.flatMap((request) => {
    const row =
      request.shiftId === null ? undefined : rowsById.get(request.shiftId);

    return row === undefined
      ? []
      : [
          toAttendancePendingFix({
            request,
            row,
            settings,
            includeReason: isManager || row.memberId === callerId,
          }),
        ];
  });
};

const listLogs = (
  client: ApiClient,
  filter: Record<string, unknown>,
): Promise<ActivityLogRow[]> =>
  listAllPages<ActivityLogRow>({
    client,
    queryName: 'shiftActivityLogs',
    filter,
    orderBy: [{ createdAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: ACTIVITY_LOG_SELECTION,
  });

const readLockedMonths = async (
  client: ApiClient,
  dates: string[],
): Promise<string[]> => {
  const lockedMonths: string[] = [];

  for (const month of new Set(dates.map(getMonthOfIctDate))) {
    if (await isMonthLocked(client, month)) {
      lockedMonths.push(month);
    }
  }

  return lockedMonths;
};

// The drawer of one record: its pending fix, every logged change of the row
// and of the requests about it, and the Crisp reply that backs a fix.
const readDetail = async ({
  client,
  shiftId,
  callerId,
  isManager,
}: {
  client: ApiClient;
  shiftId: string;
  callerId: string;
  isManager: boolean;
}): Promise<
  ({ success: true } & AttendanceDetail) | { success: false; error: string }
> => {
  const [shift] = await listAllPages<AttendanceShiftRow>({
    client,
    queryName: 'shifts',
    filter: { id: { eq: shiftId } },
    orderBy: [{ id: 'AscNullsLast' }],
    selection: SHIFT_ATTENDANCE_SELECTION,
  });

  if (shift === undefined || shift.memberId === null) {
    return { success: false, error: 'Shift not found.' };
  }

  const [settings, requests, waits, lockedMonths] = await Promise.all([
    readShiftSettings(client),
    listShiftRequests(client, [{ shiftId: { eq: shiftId } }]),
    shift.startsAt === null || shift.endsAt === null
      ? Promise.resolve([])
      : listAllPages<CrispResponseWaitRow>({
          client,
          queryName: 'crispResponseWaits',
          filter: {
            and: [
              { customerMessageAt: { gte: shift.startsAt } },
              { customerMessageAt: { lt: shift.endsAt } },
            ],
          },
          orderBy: [
            { customerMessageAt: 'AscNullsLast' },
            { id: 'AscNullsLast' },
          ],
          selection: CRISP_RESPONSE_WAIT_SELECTION,
        }),
    readLockedMonths(client, [shift.date]),
  ]);
  const [shiftLogs, requestLogs] = await Promise.all([
    listLogs(client, {
      and: [{ entity: { eq: 'shift' } }, { entityId: { eq: shiftId } }],
    }),
    requests.length === 0
      ? Promise.resolve([])
      : listLogs(client, {
          and: [
            { entity: { eq: 'shiftRequest' } },
            { entityId: { in: requests.map((request) => request.id) } },
          ],
        }),
  ]);
  const logs = mergeAttendanceHistory([...shiftLogs, ...requestLogs]);
  const names = await fetchMemberNames(client, [
    shift.memberId,
    ...logs.map((log) => log.actorMemberId),
  ]);
  const [record] = toAttendanceRowViews([shift], names);
  const pendingRequest = requests.find(
    (request) =>
      request.requestType === 'ATTENDANCE_FIX' && request.status === 'PENDING',
  );

  return {
    success: true,
    record: {
      ...record,
      isEditable:
        isManager &&
        lockedMonths.length === 0 &&
        checkAttendanceEditable(shift).ok,
    },
    pendingFix:
      pendingRequest === undefined
        ? null
        : toAttendancePendingFix({
            request: pendingRequest,
            row: shift,
            settings,
            includeReason: isManager || shift.memberId === callerId,
          }),
    history: logs.map((log) => ({
      id: log.id,
      createdAt: log.createdAt,
      action: log.action,
      entity: log.entity,
      actorMemberId: log.actorMemberId,
      actorName:
        log.actorMemberId === null
          ? null
          : (names.get(log.actorMemberId) ?? null),
      // Values can hold review notes and pay fields a CS must not see.
      oldValue: isManager ? log.oldValue : null,
      newValue: isManager ? log.newValue : null,
    })),
    lastCrispReplyAt: findLastCrispReplyAt(waits, shiftId),
    autoCloseAfterMinutes: settings.autoCloseAfterMinutes,
  };
};

// The whole team's attendance for a date range; a CS gets the same rows and
// no way to edit them (AC-2). `isEditable` folds the role, the month lock and
// the row's own state, so the screen needs no rule of its own. `?shiftId=`
// answers one record with its history instead, for the drawer.
const handler = async (
  event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const queryParameters: QueryParameters = event.queryStringParameters ?? {};
    const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
    const detailShiftId = readRequestText(queryParameters.shiftId);

    if (detailShiftId !== null) {
      return await readDetail({
        client: createAppClient(),
        shiftId: detailShiftId,
        callerId: access.workspaceMemberId,
        isManager,
      });
    }

    const now = new Date();
    const query = readAttendanceQuery(queryParameters, now);

    if (!query.ok) {
      return { success: false, error: query.error, values: query.values };
    }

    const client = createAppClient();
    const today = getTodayIct(now);
    const [allRows, settings, dutyRows, members, templates] = await Promise.all(
      [
        listAttendanceRows({ client, query }),
        readShiftSettings(client),
        listScheduleRows(
          client,
          addDaysToIsoDate(today, -1),
          addDaysToIsoDate(today, 1),
        ),
        listShiftMembers(client),
        listAllShiftTemplates(client),
      ],
    );
    const lockedMonths = await readLockedMonths(
      client,
      allRows.map((row) => row.date),
    );
    const activeMemberIds = members.flatMap((member) =>
      member.isActive && member.memberId !== null ? [member.memberId] : [],
    );
    const memberNameById = await fetchMemberNames(client, [
      ...allRows.map((row) => row.memberId),
      ...dutyRows.map((row) => row.memberId),
      ...activeMemberIds,
    ]);
    const shownRows = allRows.filter((row) =>
      matchesAttendanceFilter(row, query.filter),
    );

    const overview: AttendanceOverview = {
      now: now.toISOString(),
      today,
      fromDate: query.fromDate,
      toDate: query.toDate,
      filter: query.filter,
      canManage: isManager,
      lockedMonths,
      counts: countAttendanceFilters(allRows),
      rows: toAttendanceRowViews(shownRows, memberNameById).map((row) => ({
        ...row,
        isEditable:
          isManager &&
          !lockedMonths.includes(getMonthOfIctDate(row.date)) &&
          checkAttendanceEditable(row).ok,
      })),
      pendingFixes: await listPendingFixes({
        client,
        rows: shownRows,
        settings,
        callerId: access.workspaceMemberId,
        isManager,
      }),
      onDuty: listOnDuty(dutyRows, now, memberNameById),
      nextShifts: listNextShifts(dutyRows, now, memberNameById),
      members: activeMemberIds
        .map((memberId) => ({
          memberId,
          memberName: memberNameById.get(memberId) ?? null,
        }))
        .sort((left, right) =>
          (left.memberName ?? '').localeCompare(right.memberName ?? ''),
        ),
      templates: templates
        .filter((template) => template.isActive)
        .sort(
          (left, right) =>
            left.startTime.localeCompare(right.startTime) ||
            left.code.localeCompare(right.code),
        )
        .map(({ id, name, code, startTime, endTime, minHours, maxHours }) => ({
          id,
          name,
          code,
          startTime,
          endTime,
          minHours,
          maxHours,
        })),
      autoCloseAfterMinutes: settings.autoCloseAfterMinutes,
    };

    return { success: true, ...overview };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_ATTENDANCE_LIST_LOGIC_FUNCTION_UID,
  name: 'cs-shift-attendance',
  description:
    "Route: the team's attendance for a date range with filters, counts and who is on duty, or one record with its history; read-only for a CS.",
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_ATTENDANCE_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
