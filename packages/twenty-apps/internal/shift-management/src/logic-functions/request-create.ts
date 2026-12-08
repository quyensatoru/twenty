import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { CS_SHIFT_REQUEST_CREATE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_REQUEST_CREATE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type PlannedNotification } from '../types/planned-notification';
import { type RequestMessage } from '../types/request-message';
import { type ShiftRow } from '../types/shift-row';
import { buildShiftRequestName } from '../utils/build-record-names.util';
import {
  planCoverNeededNotices,
  planLateLeaveNotice,
  planRequestCreatedNotice,
  planSubstituteAskedNotice,
  planSwapProposedNotice,
} from '../utils/build-request-notification.util';
import { buildWholeRowPiece } from '../utils/plan-takeover-split.util';
import { readAttendancePunch } from '../utils/read-attendance-punch.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import { validateClaim } from '../utils/validate-claim.util';
import {
  buildLeaveHoursWarning,
  checkNoOpenRequest,
  isStartedWithoutCheckIn,
  readCreatableRequestType,
  readRequestText,
  validateAttendanceFixRequest,
  validateLeaveRequest,
  validateSwapRequest,
} from '../utils/validate-request-create.util';
import { createAppClient } from './utils/create-app-client.util';
import { createShiftRequest } from './utils/create-shift-request.util';
import { fetchMemberNames } from './utils/fetch-member-names.util';
import { fetchShiftMember } from './utils/fetch-shift-member.util';
import { fetchShiftTemplate } from './utils/fetch-shift-template.util';
import { fetchShift } from './utils/fetch-shift.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import { listMemberWeekRows } from './utils/list-member-week-rows.util';
import { listShiftRequests } from './utils/list-shift-requests.util';
import { notify } from './utils/notify.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { readShiftSettings } from './utils/read-shift-settings.util';
import { updateShift } from './utils/update-shift.util';
import { writeActivityLog } from './utils/write-activity-log.util';

type CreateBody = {
  type?: unknown;
  shiftId?: unknown;
  reason?: unknown;
  coverMode?: unknown;
  substituteMemberId?: unknown;
  segmentStartTime?: unknown;
  segmentEndTime?: unknown;
  swapShiftId?: unknown;
  proposedCheckInAt?: unknown;
  proposedCheckOutAt?: unknown;
};

const refuse = (error: RequestMessage) => ({
  success: false,
  error: error.message,
  values: error.values,
});

// "+ Tạo đơn" (spec 6): a leave, a swap or an attendance fix on the caller's
// own shift. A leave marks the row as needing cover and either opens it to
// the team (the CTV group hears about it) or asks one substitute. A leave on
// a started shift with no check-in is a late cancel at once: 0h, counted,
// and the managers are told.
const handler = async (
  event: RoutePayload<CreateBody>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'READ');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const type = readCreatableRequestType(body.type);

    if (type === null) {
      return { success: false, error: 'Choose a request type.' };
    }

    const shiftId = readRequestText(body.shiftId);

    if (shiftId === null) {
      return { success: false, error: 'shiftId is required.' };
    }

    const reason = readRequestText(body.reason);

    if (reason === null) {
      return { success: false, error: 'Give a reason.' };
    }

    const client = createAppClient();
    const shift = await fetchShift(client, shiftId);

    if (shift === null) {
      return { success: false, error: 'Shift not found.' };
    }

    const now = new Date();
    const requesterId = access.workspaceMemberId;
    const openRequests = await listShiftRequests(client, [
      { shiftId: { eq: shiftId } },
      { requesterId: { eq: requesterId } },
      { status: { in: ['PENDING', 'OPEN_FOR_COVER'] } },
    ]);

    const openCheck = checkNoOpenRequest({ type, openRequests });

    if (!openCheck.ok) {
      return { success: false, error: openCheck.error.message };
    }

    const settings = await readShiftSettings(client);
    const names = await fetchMemberNames(client, [requesterId]);
    const requesterName = names.get(requesterId) ?? null;
    const notices: PlannedNotification[] = [];
    let swapPartner: { shift: ShiftRow; memberId: string } | null = null;
    let data: Record<string, unknown>;
    const isLateLeave =
      type === 'LEAVE' &&
      shift.memberId === requesterId &&
      isStartedWithoutCheckIn(shift, now);

    if (isLateLeave) {
      const check = validateLeaveRequest({
        shift,
        requesterId,
        coverMode: null,
        substituteMemberId: null,
        now,
      });

      if (!check.ok) {
        return refuse(check.error);
      }

      data = {
        status: 'APPROVED',
        reviewedAt: now.toISOString(),
        warnings: [],
      };
    } else if (type === 'LEAVE') {
      const check = validateLeaveRequest({
        shift,
        requesterId,
        coverMode: body.coverMode,
        substituteMemberId: body.substituteMemberId,
        now,
      });

      if (!check.ok) {
        return refuse(check.error);
      }

      const warnings: RequestMessage[] = [];
      const substituteId =
        body.coverMode === 'ARRANGED'
          ? readRequestText(body.substituteMemberId)
          : null;
      let window = {
        startTime: shift.startTime ?? '',
        endTime: shift.endTime ?? '',
      };

      if (substituteId !== null) {
        if ((await fetchShiftMember(client, substituteId)) === null) {
          return {
            success: false,
            error: 'This person is not a CS Shift member.',
          };
        }

        const template =
          shift.shiftTemplateId === null
            ? null
            : await fetchShiftTemplate(client, shift.shiftTemplateId);
        const validation = validateClaim({
          segment: {
            shiftId: shift.id,
            date: shift.date,
            startTime: shift.startTime ?? '',
            endTime: shift.endTime ?? '',
            startsAt: shift.startsAt ?? '',
            holderId: requesterId,
            isManagerOnly: false,
            allowedMemberIds: template?.allowedMemberIds ?? null,
          },
          window: {
            startTime: body.segmentStartTime ?? shift.startTime,
            endTime: body.segmentEndTime ?? shift.endTime,
          },
          claimant: { memberId: substituteId, isManager: false },
          claimantRows: await listMemberWeekRows({
            client,
            memberId: substituteId,
            date: shift.date,
          }),
          otherClaims: [],
          settings,
          now,
        });

        if (!validation.ok) {
          return refuse(validation.error);
        }

        warnings.push(...validation.warnings);
        window = {
          startTime: validation.window.startTime,
          endTime: validation.window.endTime,
        };
      }

      const hoursWarning = buildLeaveHoursWarning({
        shift,
        weekRows: await listMemberWeekRows({
          client,
          memberId: requesterId,
          date: shift.date,
        }),
        minWeeklyHours: settings.minWeeklyHours,
      });

      if (hoursWarning !== null) {
        warnings.push(hoursWarning);
      }

      data = {
        status: substituteId === null ? 'OPEN_FOR_COVER' : 'PENDING',
        coverMode: substituteId === null ? 'OPEN_TEAM' : 'ARRANGED',
        substituteMemberId: substituteId,
        segmentStartTime: substituteId === null ? null : window.startTime,
        segmentEndTime: substituteId === null ? null : window.endTime,
        warnings,
      };
    } else if (type === 'SWAP') {
      const swapShiftId = readRequestText(body.swapShiftId);
      const otherShift =
        swapShiftId === null ? null : await fetchShift(client, swapShiftId);
      const check = validateSwapRequest({
        shift,
        otherShift,
        requesterId,
        now,
      });

      if (!check.ok || otherShift === null || otherShift.memberId === null) {
        return refuse(
          check.ok
            ? { message: 'Pick an upcoming shift held by another member.' }
            : check.error,
        );
      }

      data = {
        status: 'PENDING',
        swapShiftId: otherShift.id,
        substituteMemberId: otherShift.memberId,
      };
      swapPartner = { shift: otherShift, memberId: otherShift.memberId };
    } else {
      const checkIn = readAttendancePunch(
        body.proposedCheckInAt,
        'proposedCheckInAt',
      );
      const checkOut = readAttendancePunch(
        body.proposedCheckOutAt,
        'proposedCheckOutAt',
      );

      if (!checkIn.ok) {
        return { success: false, error: checkIn.error, values: checkIn.values };
      }

      if (!checkOut.ok) {
        return {
          success: false,
          error: checkOut.error,
          values: checkOut.values,
        };
      }

      const check = validateAttendanceFixRequest({
        shift,
        requesterId,
        checkInAt: checkIn.punch,
        checkOutAt: checkOut.punch,
        now,
      });

      if (!check.ok) {
        return refuse(check.error);
      }

      data = {
        status: 'PENDING',
        proposedCheckInAt: checkIn.punch ?? null,
        proposedCheckOutAt: checkOut.punch ?? null,
      };
    }

    const created = await createShiftRequest(client, {
      name: buildShiftRequestName({
        requestType: type,
        requesterName,
        shift,
      }),
      requestType: type,
      requesterId,
      shiftId,
      reason,
      ...data,
    });

    if (swapPartner !== null) {
      notices.push(
        planSwapProposedNotice({
          request: created,
          shift,
          otherShift: swapPartner.shift,
          requesterName,
          otherMemberId: swapPartner.memberId,
        }),
      );
    }

    if (isLateLeave) {
      await updateShift(client, shift.id, {
        status: 'CANCELLED',
        cancelledAt: now.toISOString(),
        cancelledById: requesterId,
        cancelReason: reason,
        isLateCancel: true,
        cancelledViaRequest: false,
        needsCover: false,
        requestId: created.id,
      });
      notices.push(
        planLateLeaveNotice({
          request: created,
          shift,
          requesterName,
          actorMemberId: requesterId,
        }),
      );
    } else if (type === 'LEAVE') {
      await updateShift(client, shift.id, {
        needsCover: true,
        requestId: created.id,
      });

      if (created.substituteMemberId === null) {
        notices.push(
          ...planCoverNeededNotices({
            shift,
            linkShiftId: shift.id,
            pieces: [buildWholeRowPiece(shift, settings.takeoverMinHours)],
            dedupeKey: `cover-needed:${created.id}`,
            actorMemberId: requesterId,
          }),
        );
      } else {
        notices.push(
          planSubstituteAskedNotice({
            leave: created,
            shift,
            requesterName,
            substituteId: created.substituteMemberId,
            window: {
              startTime: created.segmentStartTime ?? shift.startTime ?? '',
              endTime: created.segmentEndTime ?? shift.endTime ?? '',
            },
          }),
        );
      }
    }

    await writeActivityLog(client, {
      actorMemberId: requesterId,
      action: 'REQUEST_CREATE',
      entity: 'shiftRequest',
      entityId: created.id,
      summary: `${isLateLeave ? 'Left a started shift (late cancel) with a' : 'Sent a'} ${type} request on ${shift.templateCode ?? shift.name} ${shift.date}`,
      newValue: { type, shiftId, ...data },
    });

    const outcomes = await Promise.allSettled(
      [
        ...(isLateLeave
          ? []
          : [
              planRequestCreatedNotice({
                request: created,
                shift,
                requesterName,
                window: null,
                isAutoApproved: false,
                hasWarnings: (created.warnings ?? []).length > 0,
                actorMemberId: requesterId,
              }),
            ]),
        ...notices,
      ].map((notice) => notify(client, notice)),
    );

    return {
      success: true,
      request: created,
      warnings: created.warnings ?? [],
      notificationFailureCount: outcomes.filter(
        (outcome) => outcome.status === 'rejected',
      ).length,
    };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_REQUEST_CREATE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-request-create',
  description:
    'Route: sends a leave, swap or attendance-fix request on one of the caller’s shifts.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_REQUEST_CREATE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
