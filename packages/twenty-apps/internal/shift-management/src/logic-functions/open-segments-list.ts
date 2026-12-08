import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { OPEN_SEGMENT_LOOKAHEAD_DAYS } from '../constants/query-limits';
import { CS_SHIFT_OPEN_SEGMENTS_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_OPEN_SEGMENTS_LIST_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { buildOpenSegments } from '../utils/build-open-segments.util';
import { listEmptySeatRows } from '../utils/list-empty-seat-rows.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { isTemplateAllowedFor } from '../utils/registration-rows.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { addDaysToIsoDate } from '../utils/shift-calendar.util';
import { getTodayIct } from '../utils/shift-time.util';
import { getWeekStart } from '../utils/shift-week-window.util';
import { createAppClient } from './utils/create-app-client.util';
import { ensureWeekShifts } from './utils/ensure-week-shifts.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listActiveSpecialDays } from './utils/list-active-special-days.util';
import { listAllShiftTemplates } from './utils/list-all-shift-templates.util';
import { loadSegmentState } from './utils/load-segment-state.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';

// "Ca team đang cần người thay": every upcoming segment with hours left to
// claim, with the free and taken parts of each, and the running week's
// required seats nobody holds. `canClaim` already applies the caller's role;
// the claim route checks everything again.
const handler = async (
  _event: RoutePayload<unknown>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const now = new Date();
    const today = getTodayIct(now);
    const client = createAppClient();
    const runningWeek = getWeekStart(today);

    // Without its fixed rows the week's seats would all read as empty.
    await ensureWeekShifts(client, runningWeek, now);

    const [settings, state, templates, holidays] = await Promise.all([
      readShiftSettings(client),
      loadSegmentState({
        client,
        fromDate: today,
        toDate: addDaysToIsoDate(today, OPEN_SEGMENT_LOOKAHEAD_DAYS - 1),
      }),
      listAllShiftTemplates(client),
      listActiveSpecialDays(client),
    ]);
    const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
    const callerId = access.workspaceMemberId;
    const emptySeatRows = listEmptySeatRows({
      weekStart: runningWeek,
      templates,
      rows: state.rows,
      holidays,
      now,
    });
    const segments = buildOpenSegments({
      rows: [...state.rows, ...emptySeatRows],
      leaves: state.leaves,
      claims: state.pendingClaims,
      templates,
      settings,
      now,
    }).filter(
      (segment) =>
        isManager ||
        segment.holderId === callerId ||
        isTemplateAllowedFor(segment, callerId),
    );
    const names = await fetchMemberNames(client, [
      ...segments.map((segment) => segment.holderId),
      ...segments.flatMap((segment) =>
        segment.takenPieces.map((piece) => piece.memberId),
      ),
    ]);
    return {
      success: true,
      segments: segments.map((segment) => ({
        ...segment,
        holderName:
          segment.holderId === null
            ? null
            : (names.get(segment.holderId) ?? null),
        isOwn: segment.holderId === callerId,
        freePieces: segment.freePieces.map((piece) => ({
          ...piece,
          canClaim:
            segment.holderId !== callerId &&
            (isManager || !piece.isManagerOnly),
        })),
        takenPieces: segment.takenPieces.map((piece) => ({
          ...piece,
          memberName:
            piece.memberId === null
              ? null
              : (names.get(piece.memberId) ?? null),
        })),
      })),
      takeoverMinHours: settings.takeoverMinHours,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_OPEN_SEGMENTS_LIST_LOGIC_FUNCTION_UID,
  name: 'cs-shift-open-segments-list',
  description:
    'Route: upcoming shift segments that still need someone, with their free and claimed hours.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_OPEN_SEGMENTS_ROUTE_PATH,
    httpMethod: 'GET',
    isAuthRequired: true,
  },
  handler,
});
