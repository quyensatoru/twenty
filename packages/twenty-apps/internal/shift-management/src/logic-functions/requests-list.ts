import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { REQUEST_SHIFT_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_REQUESTS_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REQUESTS_LIST_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ApiClient } from '../types/api-client';
import {
  type RequestImpact,
  type RequestShift,
  type RequestsOverview,
} from '../types/requests-overview';
import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { buildRequestFormOptions } from '../utils/build-request-form-options.util';
import { buildRequestImpact } from '../utils/build-request-impact.util';
import {
  planRequestApproval,
  type RequestDecision,
} from '../utils/plan-request-approval.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readRequestsQuery } from '../utils/read-requests-query.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { addDaysToIsoDate } from '../utils/shift-calendar.util';
import { getMonthOfIctDate } from '../utils/timesheet-month.util';
import { getTodayIct } from '../utils/shift-time.util';
import {
  getRegistrationWeek,
  getWeekStart,
} from '../utils/shift-week-window.util';
import { createAppClient } from './utils/create-app-client.util';
import { ensureWeekShifts } from './utils/ensure-week-shifts.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isMonthLocked } from './utils/is-month-locked.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listScheduleRows } from './utils/list-schedule-rows.util';
import { listShiftMembers } from './utils/list-shift-members.util';
import { listShiftRequests } from './utils/list-shift-requests.util';
import { listShiftsByIds } from './utils/list-shifts-by-ids.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';

const UNDECIDED_STATUSES = ['PENDING', 'OPEN_FOR_COVER'];
const SHIFT_NOT_FOUND = 'Shift not found.';
const MONTH_LOCKED =
  'This month is locked. Unlock it before changing its shifts.';
const LAST_DAY_OFFSET = 6;
const DAYS_PER_WEEK = 7;
// The form lists started shifts this far back and upcoming ones through the
// week after next, reading those weeks whole for the hours left after a leave.
const PAST_SHIFT_LOOKBACK_DAYS = 14;
const FORM_WEEKS_BACK = 2;
const FORM_WEEKS_AHEAD = 3;

const byNewest = (left: ShiftRequestRow, right: ShiftRequestRow): number =>
  Date.parse(right.createdAt) - Date.parse(left.createdAt);

// What approving each undecided request would write, planned by the approval
// itself against the rows of its week(s).
const planImpacts = async ({
  client,
  requests,
  shiftsById,
  settings,
  actorMemberId,
  now,
}: {
  client: ApiClient;
  requests: ShiftRequestRow[];
  shiftsById: Map<string, RequestShift>;
  settings: ShiftSettings;
  actorMemberId: string;
  now: Date;
}): Promise<Record<string, RequestImpact>> => {
  const undecided = requests.filter((request) =>
    UNDECIDED_STATUSES.includes(request.status),
  );
  const weekStartsOf = (request: ShiftRequestRow): string[] =>
    [request.shiftId, request.swapShiftId].flatMap((shiftId) => {
      const shift = shiftId === null ? undefined : shiftsById.get(shiftId);

      return shift === undefined ? [] : [getWeekStart(shift.date)];
    });
  const weekStarts = [...new Set(undecided.flatMap(weekStartsOf))];

  if (undecided.length === 0) {
    return {};
  }

  const rowsByWeek = new Map(
    await Promise.all(
      weekStarts.map(
        async (weekStart) =>
          [
            weekStart,
            await listScheduleRows(
              client,
              weekStart,
              addDaysToIsoDate(weekStart, LAST_DAY_OFFSET),
            ),
          ] as const,
      ),
    ),
  );
  const requestsById = new Map(
    requests.map((request) => [request.id, request]),
  );
  const missingParentIds = undecided.flatMap((request) =>
    request.parentRequestId === null ||
    requestsById.has(request.parentRequestId)
      ? []
      : [request.parentRequestId],
  );

  if (missingParentIds.length > 0) {
    for (const parent of await listShiftRequests(client, [
      { id: { in: [...new Set(missingParentIds)] } },
    ])) {
      requestsById.set(parent.id, parent);
    }
  }

  const allRows = [...rowsByWeek.values()].flat();
  const memberNameById = await fetchMemberNames(client, [
    ...allRows.map((row) => row.memberId),
    ...undecided.flatMap((request) => [
      request.requesterId,
      request.substituteMemberId,
    ]),
  ]);
  const lockedByMonth = new Map<string, Promise<boolean>>();
  const isLocked = (month: string) => {
    if (!lockedByMonth.has(month)) {
      lockedByMonth.set(month, isMonthLocked(client, month));
    }

    return lockedByMonth.get(month) as Promise<boolean>;
  };
  const impacts: Record<string, RequestImpact> = {};

  for (const request of undecided) {
    const rows: ShiftRow[] = [
      ...new Map(
        weekStartsOf(request)
          .flatMap((weekStart) => rowsByWeek.get(weekStart) ?? [])
          .map((row) => [row.id, row]),
      ).values(),
    ];
    let decision: RequestDecision =
      rows.length === 0
        ? { ok: false, error: { message: SHIFT_NOT_FOUND } }
        : planRequestApproval({
            request,
            parentLeave:
              request.parentRequestId === null
                ? null
                : (requestsById.get(request.parentRequestId) ?? null),
            rows,
            attendance: null,
            memberNames: memberNameById,
            settings,
            actorMemberId,
            reviewNote: null,
            now,
          });

    // The same refusal request-decide gives after planning (edge 21).
    if (decision.ok) {
      const months = [...new Set(decision.touchedDates.map(getMonthOfIctDate))];
      const lockedMonths = await Promise.all(months.map(isLocked));

      if (lockedMonths.some(Boolean)) {
        decision = { ok: false, error: { message: MONTH_LOCKED } };
      }
    }

    impacts[request.id] = buildRequestImpact({
      request,
      decision,
      rows,
      memberNameById,
      minWeeklyHours: settings.minWeeklyHours,
    });
  }

  return impacts;
};

// Spec 6.1 / 6.2: a CS sees the requests they sent or were asked to cover,
// with what "+ Tạo đơn" can offer them; a manager sees everyone's, by tab and
// type, with what approving each undecided one would change. Each leave
// carries its claims, so the card can show who took which hours.
const handler = async (
  event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const query = readRequestsQuery(event.queryStringParameters ?? {});

    if (!query.ok) {
      return { success: false, error: query.error };
    }

    const client = createAppClient();
    const callerId = access.workspaceMemberId;
    const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
    const now = new Date();
    let requests: ShiftRequestRow[];

    if (isManager) {
      requests = await listShiftRequests(client, query.clauses);
    } else {
      const [sent, asked] = await Promise.all([
        listShiftRequests(client, [
          ...query.clauses,
          { requesterId: { eq: callerId } },
        ]),
        listShiftRequests(client, [
          ...query.clauses,
          { substituteMemberId: { eq: callerId } },
        ]),
      ]);

      requests = [
        ...new Map(
          [...sent, ...asked].map((request) => [request.id, request]),
        ).values(),
      ].sort(byNewest);
    }

    const leaveIds = requests
      .filter((request) => request.requestType === 'LEAVE')
      .map((request) => request.id);
    const [claims, settings, members] = await Promise.all([
      leaveIds.length === 0
        ? Promise.resolve([])
        : listShiftRequests(client, [{ parentRequestId: { in: leaveIds } }]),
      readShiftSettings(client),
      listShiftMembers(client),
    ]);
    const parameters = event.queryStringParameters ?? {};

    // A manager filtering on leaves still decides them through their pending
    // takeovers, so those come along unless the tab is "Đã xử lý".
    if (
      isManager &&
      parameters.type === 'LEAVE' &&
      parameters.status !== 'DONE'
    ) {
      const listedIds = new Set(requests.map((request) => request.id));

      requests = [
        ...requests,
        ...claims.filter(
          (claim) =>
            UNDECIDED_STATUSES.includes(claim.status) &&
            !listedIds.has(claim.id),
        ),
      ];
    }

    const shifts = await listShiftsByIds<RequestShift>({
      client,
      shiftIds: requests.flatMap((request) =>
        [request.shiftId, request.swapShiftId].filter(
          (shiftId): shiftId is string => shiftId !== null,
        ),
      ),
      selection: REQUEST_SHIFT_SELECTION,
    });
    const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));
    const today = getTodayIct(now);
    const currentWeek = getWeekStart(today);
    let formRows: ShiftRow[] = [];

    if (!isManager) {
      // Next week's fixed rows exist from when registration opens.
      for (const week of new Set([currentWeek, getRegistrationWeek(now)])) {
        await ensureWeekShifts(client, week, now);
      }

      formRows = await listScheduleRows(
        client,
        addDaysToIsoDate(currentWeek, -FORM_WEEKS_BACK * DAYS_PER_WEEK),
        addDaysToIsoDate(currentWeek, FORM_WEEKS_AHEAD * DAYS_PER_WEEK - 1),
      );
    }

    const activeMemberIds = members.flatMap((member) =>
      member.isActive && member.memberId !== null ? [member.memberId] : [],
    );
    const names = await fetchMemberNames(client, [
      ...[...requests, ...claims].flatMap((request) => [
        request.requesterId,
        request.substituteMemberId,
        request.reviewerId,
      ]),
      ...shifts.map((shift) => shift.memberId),
      ...formRows.map((row) => row.memberId),
      ...activeMemberIds,
    ]);
    const readName = (memberId: string | null) =>
      memberId === null ? null : (names.get(memberId) ?? null);

    const overview: RequestsOverview = {
      now: now.toISOString(),
      callerId,
      canManage: isManager,
      requests: requests.map((request) => {
        const shift =
          request.shiftId === null
            ? null
            : (shiftsById.get(request.shiftId) ?? null);

        return {
          ...request,
          requesterName: readName(request.requesterId),
          substituteName: readName(request.substituteMemberId),
          reviewerName: readName(request.reviewerId),
          holderName: readName(shift?.memberId ?? null),
          shift,
          swapShift:
            request.swapShiftId === null
              ? null
              : (shiftsById.get(request.swapShiftId) ?? null),
          claims: claims
            .filter((claim) => claim.parentRequestId === request.id)
            .map((claim) => ({
              ...claim,
              requesterName: readName(claim.requesterId),
            })),
        };
      }),
      members: activeMemberIds
        .map((memberId) => ({ memberId, memberName: readName(memberId) }))
        .sort((left, right) =>
          (left.memberName ?? '').localeCompare(right.memberName ?? ''),
        ),
      takeoverMinHours: settings.takeoverMinHours,
      form: isManager
        ? null
        : buildRequestFormOptions({
            rows: formRows,
            callerId,
            now,
            pastFromDate: addDaysToIsoDate(today, -PAST_SHIFT_LOOKBACK_DAYS),
            memberNameById: names,
            settings,
          }),
      impacts: isManager
        ? await planImpacts({
            client,
            requests,
            shiftsById,
            settings,
            actorMemberId: callerId,
            now,
          })
        : {},
    };

    return { success: true, ...overview };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REQUESTS_LIST_LOGIC_FUNCTION_UID,
  name: 'cs-shift-requests-list',
  description:
    'Route: shift requests (own for a CS, all for a manager) with their shifts and claims, the request form options and the schedule impact of each undecided request.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REQUESTS_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
