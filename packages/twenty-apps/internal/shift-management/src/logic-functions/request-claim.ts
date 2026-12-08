import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_REQUEST_CLAIM_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REQUEST_CLAIM_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ApiClient } from '../types/api-client';
import { type RequestMessage } from '../types/request-message';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import {
  buildOpenSegments,
  type OpenSegment,
} from '../utils/build-open-segments.util';
import { buildShiftRequestName } from '../utils/build-record-names.util';
import { planRequestCreatedNotice } from '../utils/build-request-notification.util';
import {
  buildEmptySeatId,
  listEmptySeatRows,
  parseEmptySeatId,
  type EmptySeat,
} from '../utils/list-empty-seat-rows.util';
import { planRequestApproval } from '../utils/plan-request-approval.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { roleMeetsAccessLevel } from '../utils/resolve-shift-role.util';
import { getTodayIct } from '../utils/shift-time.util';
import { getWeekStart } from '../utils/shift-week-window.util';
import {
  isClaimBeatenByEarlierClaim,
  validateClaim,
  type ClaimValidation,
} from '../utils/validate-claim.util';
import { readRequestText } from '../utils/validate-request-create.util';
import { applyRequestPlan } from './utils/apply-request-plan.util';
import { createAppClient } from './utils/create-app-client.util';
import { createShiftRequest } from './utils/create-shift-request.util';
import { ensureWeekShifts } from './utils/ensure-week-shifts.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchShiftMember } from './utils/fetch-shift-member.util';
import { fetchShiftRequest } from './utils/fetch-shift-request.util';
import { fetchShift } from './utils/fetch-shift.util';
import { findLockedMonth } from './utils/find-locked-month.util';
import {
  forbidden,
  isLogicFunctionHttpResponse,
} from './utils/http-response.util';
import { listActiveSpecialDays } from './utils/list-active-special-days.util';
import { listAllShiftTemplates } from './utils/list-all-shift-templates.util';
import { listMemberWeekRows } from './utils/list-member-week-rows.util';
import { listShiftRequests } from './utils/list-shift-requests.util';
import { loadSegmentState } from './utils/load-segment-state.util';
import { notify } from './utils/notify.util';
import { openEmptySeat } from './utils/open-empty-seat.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { updateShiftRequest } from './utils/update-shift-request.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type ClaimBody = {
  shiftId?: unknown;
  startTime?: unknown;
  endTime?: unknown;
  memberId?: unknown;
  reason?: unknown;
};

const JUST_CLAIMED = 'This window was just claimed.';

type Claimant = { memberId: string; isManager: boolean };

const evaluateClaim = async ({
  client,
  shiftId,
  date,
  body,
  claimant,
  settings,
  now,
  withEmptySeats = false,
}: {
  client: ApiClient;
  shiftId: string;
  date: string;
  body: ClaimBody;
  claimant: Claimant;
  settings: ShiftSettings;
  now: Date;
  withEmptySeats?: boolean;
}): Promise<
  | { segment: null }
  | { segment: OpenSegment; validation: ClaimValidation; container: ShiftRow }
> => {
  const [state, templates, holidays] = await Promise.all([
    loadSegmentState({ client, fromDate: date, toDate: date }),
    listAllShiftTemplates(client),
    withEmptySeats ? listActiveSpecialDays(client) : Promise.resolve([]),
  ]);
  const rows = withEmptySeats
    ? [
        ...state.rows,
        ...listEmptySeatRows({
          weekStart: getWeekStart(date),
          templates,
          rows: state.rows,
          holidays,
          now,
        }).filter((row) => row.date === date),
      ]
    : state.rows;
  const container = rows.find((row) => row.id === shiftId);
  const segment = buildOpenSegments({
    rows,
    leaves: state.leaves,
    claims: state.pendingClaims,
    templates,
    settings,
    now,
  }).find((candidate) => candidate.shiftId === shiftId);

  if (segment === undefined || container === undefined) {
    return { segment: null };
  }

  return {
    segment,
    container,
    validation: validateClaim({
      segment,
      window: { startTime: body.startTime, endTime: body.endTime },
      claimant,
      claimantRows: await listMemberWeekRows({
        client,
        memberId: claimant.memberId,
        date,
      }),
      otherClaims: segment.takenPieces,
      settings,
      now,
    }),
  };
};

type ClaimRefusal = {
  success: false;
  error: string;
  values?: RequestMessage['values'];
  freePieces?: OpenSegment['freePieces'];
};

// "Nhận ca trống": a required seat of the running week nobody holds has no
// row yet. The claim is checked against the seat first, so a refused claim
// writes nothing; then the seat's OPEN row is written and claimed as usual.
const openClaimedSeat = async ({
  client,
  seat,
  body,
  claimant,
  settings,
  now,
}: {
  client: ApiClient;
  seat: EmptySeat;
  body: ClaimBody;
  claimant: Claimant;
  settings: ShiftSettings;
  now: Date;
}): Promise<{ shift: ShiftRow } | { refusal: ClaimRefusal }> => {
  const runningWeek = getWeekStart(getTodayIct(now));

  if (getWeekStart(seat.date) !== runningWeek) {
    return {
      refusal: { success: false, error: 'This shift does not need cover.' },
    };
  }

  await ensureWeekShifts(client, runningWeek, now);

  const evaluation = await evaluateClaim({
    client,
    // Seats of a slot are interchangeable: the first listed one exists while
    // any seat is still missing, whichever index the client sent.
    shiftId: buildEmptySeatId({ ...seat, seatIndex: 0 }),
    date: seat.date,
    body,
    claimant,
    settings,
    now,
    withEmptySeats: true,
  });

  if (evaluation.segment === null) {
    return {
      refusal: { success: false, error: 'This shift does not need cover.' },
    };
  }

  if (!evaluation.validation.ok) {
    return {
      refusal: {
        success: false,
        error: evaluation.validation.error.message,
        values: evaluation.validation.error.values,
        freePieces: evaluation.segment.freePieces,
      },
    };
  }

  return {
    shift: await openEmptySeat(
      client,
      evaluation.container,
      now,
      claimant.memberId,
    ),
  };
};

// "Nhận thay": claims a contiguous window of an open segment. A claim on a
// leave waits for a manager; a valid claim on a free slot is approved at once
// when the setting allows and no rule is bent (AC-18). A manager may assign
// someone (memberId) and is approved at once. Two overlapping claims saved at
// the same moment are settled after the write: the earlier one wins.
const handler = async (
  event: RoutePayload<ClaimBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const shiftId = readRequestText(body.shiftId);

    if (shiftId === null) {
      return { success: false, error: 'shiftId is required.' };
    }

    const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
    const assignedMemberId = readRequestText(body.memberId);

    if (
      assignedMemberId !== null &&
      assignedMemberId !== access.workspaceMemberId &&
      !isManager
    ) {
      return forbidden('You do not have permission to do this.');
    }

    const claimantId = assignedMemberId ?? access.workspaceMemberId;
    const client = createAppClient();

    if (
      claimantId !== access.workspaceMemberId &&
      (await fetchShiftMember(client, claimantId)) === null
    ) {
      return { success: false, error: 'This person is not a CS Shift member.' };
    }

    const now = new Date();
    const settings = await readShiftSettings(client);
    const claimant = { memberId: claimantId, isManager };
    const emptySeat = parseEmptySeatId(shiftId);
    let shift: ShiftRow | null;

    if (emptySeat === null) {
      shift = await fetchShift(client, shiftId);
    } else {
      const opened = await openClaimedSeat({
        client,
        seat: emptySeat,
        body,
        claimant,
        settings,
        now,
      });

      if ('refusal' in opened) {
        return opened.refusal;
      }

      shift = opened.shift;
    }

    if (shift === null) {
      return { success: false, error: 'Shift not found.' };
    }

    const evaluation = await evaluateClaim({
      client,
      shiftId: shift.id,
      date: shift.date,
      body,
      claimant,
      settings,
      now,
    });

    if (evaluation.segment === null) {
      return { success: false, error: 'This shift does not need cover.' };
    }

    const { segment, validation } = evaluation;

    if (!validation.ok) {
      return {
        success: false,
        error: validation.error.message,
        values: validation.error.values,
        freePieces: segment.freePieces,
      };
    }

    const names = await fetchMemberNames(client, [claimantId]);
    const created = await createShiftRequest(client, {
      name: buildShiftRequestName({
        requestType: 'CLAIM',
        requesterName: names.get(claimantId) ?? null,
        shift,
      }),
      requestType: 'CLAIM',
      status: 'PENDING',
      requesterId: claimantId,
      shiftId: segment.shiftId,
      parentRequestId: segment.leaveRequestId,
      segmentStartTime: validation.window.startTime,
      segmentEndTime: validation.window.endTime,
      reason: readRequestText(body.reason),
      warnings: validation.warnings,
    });

    const rivals = await listShiftRequests(client, [
      { requestType: { eq: 'CLAIM' } },
      { status: { in: ['PENDING', 'APPROVED'] } },
      segment.leaveRequestId === null
        ? { shiftId: { eq: segment.shiftId } }
        : { parentRequestId: { eq: segment.leaveRequestId } },
    ]);

    if (
      isClaimBeatenByEarlierClaim({ claim: created, others: rivals, segment })
    ) {
      await updateShiftRequest(client, created.id, {
        status: 'CANCELLED',
        reviewNote: 'Another claim on the same hours was saved first.',
      });

      return { success: false, error: JUST_CLAIMED };
    }

    await writeActivityLog(client, {
      actorMemberId: access.workspaceMemberId,
      action: 'REQUEST_CREATE',
      entity: 'shiftRequest',
      entityId: created.id,
      summary: `Claimed ${validation.window.startTime}-${validation.window.endTime} of ${shift.templateCode ?? shift.name} ${shift.date}${claimantId === access.workspaceMemberId ? '' : ` for member ${claimantId}`}`,
      newValue: {
        shiftId: segment.shiftId,
        parentRequestId: segment.leaveRequestId,
        warnings: validation.warnings,
      },
    });

    const isLeaveClaim = segment.leaveRequestId !== null;
    const shouldApprove =
      isManager ||
      (!isLeaveClaim &&
        settings.autoApproveValidClaims &&
        validation.warnings.length === 0);
    let status = created.status;
    let notificationFailureCount = 0;

    if (shouldApprove) {
      const state = await loadSegmentState({
        client,
        fromDate: shift.date,
        toDate: shift.date,
      });
      const parentLeave =
        segment.leaveRequestId === null
          ? null
          : await fetchShiftRequest(client, segment.leaveRequestId);
      const decision = planRequestApproval({
        request: created,
        parentLeave,
        rows: state.rows,
        attendance: null,
        memberNames: names,
        settings,
        actorMemberId: isManager ? access.workspaceMemberId : null,
        reviewNote: null,
        now,
      });

      if (
        decision.ok &&
        (await findLockedMonth(client, decision.touchedDates)) === null
      ) {
        const applied = await applyRequestPlan({
          client,
          plan: decision,
          existingRows: state.rows,
          action: isManager ? 'REQUEST_ASSIGN' : 'REQUEST_AUTO_APPROVE',
          actorMemberId: isManager ? access.workspaceMemberId : null,
        });

        status = 'APPROVED';
        notificationFailureCount += applied.notificationFailureCount;
      }
    }

    const outcomes = await Promise.allSettled([
      notify(
        client,
        planRequestCreatedNotice({
          request: created,
          shift,
          requesterName: names.get(claimantId) ?? null,
          window: validation.window,
          isAutoApproved: status === 'APPROVED',
          hasWarnings: validation.warnings.length > 0,
          actorMemberId: access.workspaceMemberId,
        }),
      ),
    ]);

    return {
      success: true,
      request: { ...created, status },
      warnings: validation.warnings,
      isApproved: status === 'APPROVED',
      notificationFailureCount:
        notificationFailureCount +
        outcomes.filter((outcome) => outcome.status === 'rejected').length,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REQUEST_CLAIM_LOGIC_FUNCTION_UID,
  name: 'cs-shift-request-claim',
  description:
    'Route: claims a window of a segment that needs cover; approves it at once when the rules allow.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REQUEST_CLAIM_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
