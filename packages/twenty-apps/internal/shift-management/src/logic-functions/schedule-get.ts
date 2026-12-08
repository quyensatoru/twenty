import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_SCHEDULE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_SCHEDULE_GET_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ScheduleOverview } from '../types/schedule-overview';
import { buildOpenSegments } from '../utils/build-open-segments.util';
import {
  listScheduleEmptySlots,
  selectLateCancelBanners,
} from '../utils/build-schedule-alerts.util';
import {
  buildScheduleMonthDays,
  buildScheduleTables,
} from '../utils/build-schedule-grid.util';
import { computeWeekCoverage } from '../utils/compute-week-coverage.util';
import { planVirtualFixedRows } from '../utils/plan-virtual-fixed-rows.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readScheduleQuery } from '../utils/read-schedule-query.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { addDaysToIsoDate } from '../utils/shift-calendar.util';
import { getTodayIct } from '../utils/shift-time.util';
import {
  getRegistrationDeadline,
  getRegistrationWeek,
  getWeekStart,
} from '../utils/shift-week-window.util';
import {
  countAttendanceIncidents,
  findNextShift,
  listHolidaysInRange,
  listNotSubmittedMemberIds,
  listOnDuty,
  summarizeMemberHours,
} from '../utils/summarize-schedule.util';
import { createAppClient } from './utils/create-app-client.util';
import { ensureWeekShifts } from './utils/ensure-week-shifts.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listActiveSpecialDays } from './utils/list-active-special-days.util';
import { listAllShiftTemplates } from './utils/list-all-shift-templates.util';
import {
  listLateCancelRows,
  listScheduleRows,
} from './utils/list-schedule-rows.util';
import { listShiftMembers } from './utils/list-shift-members.util';
import { listWeekSubmissions } from './utils/list-week-submissions.util';
import { loadSegmentRequests } from './utils/load-segment-state.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';

type QueryParameters = Record<string, string | undefined>;

const LAST_DAY_OFFSET = 6;
// A late cancel is under 48h before its start, so an unseen one older than
// this is about a shift long over.
const LATE_CANCEL_LOOKBACK_DAYS = 14;

// The team's schedule for a week (or `?month=`), with the cards, the hours per
// CS, next week's registration and, for a manager, what needs acting on: late
// cancels not yet seen, open required slots and who has not submitted.
const handler = async (
  event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const now = new Date();
    const parameters: QueryParameters = event.queryStringParameters ?? {};
    const query = readScheduleQuery(
      { weekStart: parameters.weekStart, month: parameters.month },
      now,
    );

    if (!query.ok) {
      return { success: false, error: query.error };
    }

    const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
    const client = createAppClient();
    const today = getTodayIct(now);
    const currentWeek = getWeekStart(today);
    const registrationWeek = getRegistrationWeek(now);

    // Fixed rows exist from the week registration opens; later weeks are left
    // to the tick so a template edit still reaches them (edge 4).
    for (const weekStart of new Set([...query.weekStarts, registrationWeek])) {
      if (weekStart >= currentWeek && weekStart <= registrationWeek) {
        await ensureWeekShifts(client, weekStart, now);
      }
    }

    const [
      settings,
      templates,
      specialDays,
      members,
      rows,
      registrationRows,
      dutyRows,
      submissions,
      lateCancelRows,
    ] = await Promise.all([
      readShiftSettings(client),
      listAllShiftTemplates(client),
      listActiveSpecialDays(client),
      listShiftMembers(client),
      listScheduleRows(client, query.fromDate, query.toDate),
      listScheduleRows(
        client,
        registrationWeek,
        addDaysToIsoDate(registrationWeek, LAST_DAY_OFFSET),
      ),
      listScheduleRows(
        client,
        addDaysToIsoDate(today, -1),
        addDaysToIsoDate(today, 1),
      ),
      listWeekSubmissions(client, registrationWeek),
      isManager
        ? listLateCancelRows(
            client,
            addDaysToIsoDate(today, -LATE_CANCEL_LOOKBACK_DAYS),
          )
        : Promise.resolve([]),
    ]);

    const rangeDates = new Set(query.dates);
    const plannedRows = planVirtualFixedRows({
      weekStarts: query.weekStarts,
      registrationWeek,
      templates,
      members,
      holidays: specialDays,
      rows,
      now,
    }).filter((row) => rangeDates.has(row.date));
    const scheduleRows = [...rows, ...plannedRows];
    const activeMembers = members.filter(
      (member) => member.isActive && member.memberId !== null,
    );
    const [memberNameById, segmentRequests] = await Promise.all([
      fetchMemberNames(client, [
        ...activeMembers.map((member) => member.memberId),
        ...[...scheduleRows, ...dutyRows, ...lateCancelRows].map(
          (row) => row.memberId,
        ),
        ...templates.flatMap((template) => template.allowedMemberIds ?? []),
      ]),
      isManager ? loadSegmentRequests(client, rows) : Promise.resolve(null),
    ]);
    const cells = query.weekStarts
      .flatMap(
        (weekStart) =>
          computeWeekCoverage({
            weekStart,
            templates,
            shifts: scheduleRows,
            now,
          }).cells,
      )
      .filter((cell) => rangeDates.has(cell.date));
    const requiredCells = cells.filter((cell) => cell.isRequired);
    const registrationCoverage = computeWeekCoverage({
      weekStart: registrationWeek,
      templates,
      shifts: registrationRows,
      now,
    });
    const notSubmitted = listNotSubmittedMemberIds({
      members,
      submissions,
      weekStart: registrationWeek,
    });

    const overview: ScheduleOverview = {
      mode: query.mode,
      weekStart: query.weekStart,
      month: query.month,
      fromDate: query.fromDate,
      toDate: query.toDate,
      today,
      canManage: isManager,
      minWeeklyHours: settings.minWeeklyHours,
      holidays: listHolidaysInRange(query.dates, specialDays),
      tables:
        query.weekStart === null
          ? null
          : buildScheduleTables({
              weekStart: query.weekStart,
              templates,
              rows: scheduleRows,
              now,
              memberNameById,
              isManager,
            }),
      monthDays:
        query.mode === 'MONTH'
          ? buildScheduleMonthDays({
              dates: query.dates,
              cells,
              rows: scheduleRows,
              templates,
              now,
              memberNameById,
            })
          : null,
      coverage: {
        requiredSlots: requiredCells.reduce(
          (total, cell) => total + cell.headcount,
          0,
        ),
        filledSlots: requiredCells.reduce(
          (total, cell) => total + cell.filledUnits,
          0,
        ),
      },
      onDuty: listOnDuty(dutyRows, now, memberNameById),
      nextShift: findNextShift(dutyRows, now, memberNameById),
      incidents: countAttendanceIncidents(rows),
      registration: {
        weekStart: registrationWeek,
        deadline: getRegistrationDeadline(
          registrationWeek,
          settings.registrationDeadlineTime,
        ).toISOString(),
        submittedCount:
          notSubmitted.memberCount - notSubmitted.memberIds.length,
        memberCount: notSubmitted.memberCount,
        filledSlots: registrationCoverage.filledSlots,
        requiredSlots: registrationCoverage.requiredSlots,
      },
      memberHours:
        query.mode === 'WEEK'
          ? summarizeMemberHours({
              members,
              rows: scheduleRows,
              memberNameById,
            })
          : null,
      notSubmitted: isManager
        ? notSubmitted.memberIds.map((memberId) => ({
            memberId,
            memberName: memberNameById.get(memberId) ?? null,
            role: 'CS',
          }))
        : null,
      lateCancels: isManager
        ? selectLateCancelBanners(lateCancelRows, memberNameById)
        : [],
      emptySlots:
        segmentRequests === null
          ? []
          : listScheduleEmptySlots({
              cells,
              templates,
              rows: scheduleRows,
              segments: buildOpenSegments({
                rows,
                leaves: segmentRequests.leaves,
                claims: segmentRequests.pendingClaims,
                templates,
                settings,
                now,
              }).filter((segment) => rangeDates.has(segment.date)),
            }),
      members: activeMembers
        .flatMap((member) =>
          member.memberId === null
            ? []
            : [
                {
                  memberId: member.memberId,
                  memberName: memberNameById.get(member.memberId) ?? null,
                  role: member.memberRole,
                },
              ],
        )
        .sort((left, right) =>
          (left.memberName ?? '').localeCompare(right.memberName ?? ''),
        ),
      otTemplates: isManager
        ? templates
            .filter(
              (template) =>
                template.isActive && template.dayKind === 'HOLIDAY_OT',
            )
            .sort((left, right) =>
              left.startTime.localeCompare(right.startTime),
            )
            .map(({ id, name, code, startTime, endTime }) => ({
              id,
              name,
              code,
              startTime,
              endTime,
            }))
        : [],
    };

    return { success: true, ...overview };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_SCHEDULE_GET_LOGIC_FUNCTION_UID,
  name: 'cs-shift-schedule',
  description:
    "Route: the team's schedule for a week or a month with coverage, hours per CS and, for managers, late cancels and open slots.",
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_SCHEDULE_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
