import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_REGISTRATION_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REGISTRATION_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type RegistrationRowKind } from '../types/registration-overview';
import { type RegistrationShiftRow } from '../types/registration-shift-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { readErrorMessage } from '../utils/read-error-message.util';
import { readRegistrationRequest } from '../utils/read-registration-request.util';
import {
  isActiveAssignment,
  isRegistrableTemplate,
  isTemplateAllowedFor,
  readRowMinutes,
  splitMemberRows,
} from '../utils/registration-rows.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { getRegistrationDeadline } from '../utils/shift-week-window.util';
import { countOtherSeatsBySlot } from '../utils/slot-seats.util';
import { summarizeWeekRegistration } from '../utils/summarize-week-registration.util';
import { createAppClient } from './utils/create-app-client.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchShiftMember } from './utils/fetch-shift-member.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { loadRegistrationWeek } from './utils/load-registration-week.util';
import { readShiftAccess } from './utils/read-shift-access.util';

type QueryParameters = Record<string, string | undefined>;

// What a member may know of a template: never who is allowed on it, who is
// fixed on it, or what it pays.
const toRegistrationTemplate = (template: ShiftTemplateRow) => ({
  id: template.id,
  name: template.name,
  code: template.code,
  startTime: template.startTime,
  endTime: template.endTime,
  dayKind: template.dayKind,
  headcount: template.headcount,
  isRequired: template.isRequired,
  minHours: template.minHours,
  maxHours: template.maxHours,
  color: template.color,
});

// One member's registration of one week, with what the screen needs to draw
// it: the member's own rows (fixed ones locked for a CS), who holds the other
// slots, the templates the member may pick and the rules.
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
    const query: QueryParameters = event.queryStringParameters ?? {};
    const request = readRegistrationRequest({
      weekStart: query.weekStart,
      memberId: query.memberId,
      access,
      defaultsToRegistrationWeek: true,
      now,
    });

    if (!request.ok) {
      return request.reason === 'FORBIDDEN'
        ? forbidden('You do not have permission to do this.')
        : { success: false, error: request.error };
    }

    const { weekStart, memberId } = request;
    const client = createAppClient();

    if ((await fetchShiftMember(client, memberId)) === null) {
      return { success: false, error: 'This person is not a CS Shift member.' };
    }

    const { settings, templates, rows, submission } =
      await loadRegistrationWeek({ client, weekStart, memberId, now });
    const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
    const deadline = getRegistrationDeadline(
      weekStart,
      settings.registrationDeadlineTime,
    );
    const templatesById = new Map(
      templates.map((template) => [template.id, template]),
    );
    const { fixedRows, editableRows, carriedRows } = splitMemberRows({
      rows,
      memberId,
      templatesById,
    });
    const registrableTemplates = templates.filter(
      (template) =>
        isRegistrableTemplate(template) &&
        (isManager || isTemplateAllowedFor(template, memberId)),
    );
    const visibleTemplateIds = new Set(
      registrableTemplates.map((template) => template.id),
    );
    const teamRows = rows.filter(
      (row) =>
        row.memberId !== memberId &&
        isActiveAssignment(row) &&
        row.shiftTemplateId !== null &&
        visibleTemplateIds.has(row.shiftTemplateId),
    );
    const ownRows: { row: RegistrationShiftRow; kind: RegistrationRowKind }[] =
      [
        ...fixedRows.map((row) => ({ row, kind: 'FIXED' as const })),
        ...editableRows.map((row) => ({ row, kind: 'EDITABLE' as const })),
        ...carriedRows.map((row) => ({ row, kind: 'CARRIED' as const })),
      ];
    const memberNameById = await fetchMemberNames(client, [
      memberId,
      ...teamRows.map((row) => row.memberId),
    ]);

    return {
      success: true,
      weekStart,
      memberId,
      memberName: memberNameById.get(memberId) ?? null,
      editableUntil: deadline.toISOString(),
      isEditable: isManager || now.getTime() <= deadline.getTime(),
      submittedAt:
        submission?.lastSubmittedAt ?? submission?.firstSubmittedAt ?? null,
      firstSubmittedAt: submission?.firstSubmittedAt ?? null,
      limits: {
        minWeeklyHours: settings.minWeeklyHours,
        minWeekdayShifts: settings.minWeekdayShifts,
        weekendShiftsMin: settings.weekendShiftsMin,
        weekendShiftsMax: settings.weekendShiftsMax,
        lateCancelHours: settings.lateCancelHours,
      },
      summary: summarizeWeekRegistration({
        shifts: ownRows
          .map(({ row }) => row)
          .filter((row) => row.source !== 'OT')
          .map((row) => ({ date: row.date, minutes: readRowMinutes(row) })),
        settings,
      }),
      templates: registrableTemplates.map(toRegistrationTemplate),
      myRows: ownRows
        .map(({ row, kind }) => ({
          ...row,
          kind,
          isLocked: row.source === 'FIXED' && !isManager,
          // Registration can drop it, also after the deadline, until it starts.
          canCancel:
            (kind === 'EDITABLE' || (isManager && kind === 'FIXED')) &&
            row.startsAt !== null &&
            Date.parse(row.startsAt) > now.getTime(),
        }))
        .sort(
          (left, right) =>
            left.date.localeCompare(right.date) ||
            (left.startTime ?? '').localeCompare(right.startTime ?? ''),
        ),
      takenSeats: countOtherSeatsBySlot(rows, memberId),
      teamRows: teamRows.map((row) => ({
        id: row.id,
        date: row.date,
        shiftTemplateId: row.shiftTemplateId,
        startTime: row.startTime,
        endTime: row.endTime,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        originShiftId: row.originShiftId,
        memberId: row.memberId,
        memberName:
          row.memberId === null
            ? null
            : (memberNameById.get(row.memberId) ?? null),
      })),
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REGISTRATION_LOGIC_FUNCTION_UID,
  name: 'cs-shift-registration',
  description:
    "Route: one member's registration of one week (fixed rows locked, open weekend slots, the extra night).",
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REGISTRATION_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
