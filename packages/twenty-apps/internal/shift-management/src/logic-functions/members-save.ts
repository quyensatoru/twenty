import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { SHIFT_MEMBER_SELECTION } from '../constants/record-selections';
import { CS_SHIFT_MEMBERS_SAVE_ROUTE_PATH } from '../constants/route-paths';
import { SHIFT_MEMBERS_SAVE_LOGIC_FUNCTION_UID } from '../constants/universal-identifiers';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { buildMemberEntries } from '../utils/build-member-entries.util';
import { readMemberLabel } from '../utils/build-record-names.util';
import { diffChangedFields } from '../utils/diff-changed-fields.util';
import { findMattermostLinkOwner } from '../utils/find-mattermost-link-owner.util';
import { readErrorMessage } from '../utils/read-error-message.util';
import {
  pickDefinedKeys,
  readOptionalRecordId,
} from '../utils/read-route-input.util';
import { validateMemberInput } from '../utils/validate-member-input.util';
import { createAppClient } from './utils/create-app-client.util';
import { isLogicFunctionHttpResponse } from './utils/http-response.util';
import {
  type FutureActiveShift,
  listFutureActiveShifts,
} from './utils/list-future-active-shifts.util';
import { listShiftMembers } from './utils/list-shift-members.util';
import { listWorkspaceMembers } from './utils/list-workspace-members.util';
import { notify } from './utils/notify.util';
import { readShiftAccess } from './utils/read-shift-access.util';
import { updateShift } from './utils/update-shift.util';
import { writeActivityLog } from './utils/write-activity-log.util';

const MEMBER_INPUT_KEYS = [
  'memberRole',
  'crispName',
  'mattermostUserId',
  'isActive',
] as const;

// A tab loaded before the role field became memberRole still posts `role`.
const readMemberInput = (body: Record<string, unknown>) => {
  const input = pickDefinedKeys(body, MEMBER_INPUT_KEYS);

  return input.memberRole === undefined && body.role !== undefined
    ? { ...input, memberRole: body.role }
    : input;
};

const toMemberRecord = (row: ShiftMemberRow): Record<string, unknown> => ({
  memberRole: row.memberRole,
  crispName: row.crispName,
  mattermostUserId: row.mattermostUserId,
  isActive: row.isActive,
});

// Nothing enforces one row per workspace member, so an active row wins over an
// old inactive one, then the oldest.
const pickMemberRow = (
  rows: ShiftMemberRow[],
  workspaceMemberId: string,
): ShiftMemberRow | null => {
  const own = rows.filter((row) => row.memberId === workspaceMemberId);

  return own.find((row) => row.isActive) ?? own[0] ?? null;
};

// Adds or edits one member's role, Crisp name, Mattermost link and active flag.
// Switching a member off is the leave flow (edge 3): their future shifts become
// Trống, past ones stay as they are, and managers are told.
const handler = async (
  event: RoutePayload<Record<string, unknown>>,
  context: { workspaceMemberId: string | null },
) => {
  try {
    const access = await readShiftAccess(context, 'SETTINGS_WRITE');

    if (isLogicFunctionHttpResponse(access)) {
      return access;
    }

    const body = event.body ?? {};
    const memberIdInput = readOptionalRecordId(body.memberId);

    if (!memberIdInput.ok || memberIdInput.id === null) {
      return { success: false, error: 'memberId is required.' };
    }

    const workspaceMemberId = memberIdInput.id;
    const client = createAppClient();
    const [memberRows, workspaceMembers] = await Promise.all([
      listShiftMembers(client),
      listWorkspaceMembers(client),
    ]);
    const existing = pickMemberRow(memberRows, workspaceMemberId);

    if (
      existing === null &&
      !workspaceMembers.some((member) => member.id === workspaceMemberId)
    ) {
      return { success: false, error: 'Workspace member not found.' };
    }

    const before = existing === null ? {} : toMemberRecord(existing);
    const outcome = validateMemberInput({
      ...before,
      ...readMemberInput(body),
    });

    if (!outcome.ok) {
      return { success: false, error: outcome.error };
    }

    const linkOwner = outcome.data.isActive
      ? findMattermostLinkOwner(memberRows, {
          mattermostUserId: outcome.data.mattermostUserId,
          workspaceMemberId,
        })
      : null;

    if (linkOwner !== null) {
      const owner = workspaceMembers.find(
        (candidate) => candidate.id === linkOwner.memberId,
      );

      return {
        success: false,
        error: 'This Mattermost user id is already linked to {name}.',
        values: {
          name:
            owner?.name ?? owner?.email ?? linkOwner.memberId ?? linkOwner.id,
        },
      };
    }

    const { oldValue, newValue } = diffChangedFields(before, outcome.data);
    const now = new Date();
    const isLeaving =
      existing !== null && existing.isActive && !outcome.data.isActive;
    const isReturning =
      existing !== null && !existing.isActive && outcome.data.isActive;

    if (existing !== null && Object.keys(newValue).length === 0) {
      return {
        success: true,
        member: buildMemberEntries([existing], workspaceMembers)[0],
        unfilledShiftCount: 0,
      };
    }

    const memberName =
      workspaceMembers.find((candidate) => candidate.id === workspaceMemberId)
        ?.name ?? null;
    const logMemberChange = (entityId: string) =>
      writeActivityLog(client, {
        actorMemberId: access.workspaceMemberId,
        action: existing === null ? 'MEMBER_CREATE' : 'MEMBER_UPDATE',
        entity: 'shiftMember',
        entityId,
        summary: `${existing === null ? 'Added' : 'Changed'} member ${workspaceMemberId}`,
        oldValue: existing === null ? null : oldValue,
        newValue: existing === null ? outcome.data : newValue,
      });

    let futureShifts: FutureActiveShift[] = [];

    // Leaving: every side effect first, the member row last. The row's isActive
    // is what a retry compares against, so a failure before it leaves the
    // member active and saving again repeats the leave: the sweep finds nothing
    // left to free and managers are told at least once (notify dedupes only
    // within the same minute).
    if (isLeaving) {
      futureShifts = await listFutureActiveShifts({
        client,
        now,
        memberId: workspaceMemberId,
      });

      for (const shift of futureShifts) {
        await updateShift(client, shift.id, {
          status: 'UNFILLED',
          memberId: null,
        });
      }

      await logMemberChange(existing.id);

      if (futureShifts.length > 0) {
        await writeActivityLog(client, {
          actorMemberId: access.workspaceMemberId,
          action: 'MEMBER_LEFT_SHIFTS_UNFILLED',
          entity: 'shiftMember',
          entityId: existing.id,
          summary: `${futureShifts.length} future shifts of member ${workspaceMemberId} became unfilled`,
          oldValue: {
            memberId: workspaceMemberId,
            shifts: futureShifts.map((shift) => ({
              id: shift.id,
              status: shift.status,
            })),
          },
          newValue: { memberId: null, status: 'UNFILLED' },
        });
      }

      // The zero case reads the same on a retry, when the first attempt has
      // already freed the shifts.
      await notify(client, {
        kind: 'MEMBER_LEFT',
        title: `${memberName ?? 'Một thành viên'} đã rời team CS`,
        body:
          futureShifts.length > 0
            ? `${futureShifts.length} phân ca sắp tới đã chuyển thành Trống.`
            : 'Không còn phân ca sắp tới nào gán cho người này.',
        link: '#tab=schedule',
        recipients: 'MANAGERS',
        includeCtvGroup: false,
        dedupeKey: `member-left:${existing.id}:${now.toISOString().slice(0, 16)}`,
        actorMemberId: access.workspaceMemberId,
        // The leaver's row is still active here; the notice is for who stays.
        excludedMemberIds: [workspaceMemberId],
      });
    }

    let saved: ShiftMemberRow;

    if (existing === null) {
      const { createShiftMember } = (await client.mutation({
        createShiftMember: {
          __args: {
            data: {
              ...outcome.data,
              name: readMemberLabel(memberName),
              memberId: workspaceMemberId,
              ...(outcome.data.isActive ? {} : { leftAt: now.toISOString() }),
            },
          },
          ...SHIFT_MEMBER_SELECTION,
        },
      })) as { createShiftMember: ShiftMemberRow };

      saved = createShiftMember;
    } else {
      const { updateShiftMember } = (await client.mutation({
        updateShiftMember: {
          __args: {
            id: existing.id,
            data: {
              ...newValue,
              name: readMemberLabel(memberName),
              ...(isLeaving ? { leftAt: now.toISOString() } : {}),
              ...(isReturning ? { leftAt: null } : {}),
            },
          },
          ...SHIFT_MEMBER_SELECTION,
        },
      })) as { updateShiftMember: ShiftMemberRow };

      saved = updateShiftMember;
    }

    if (!isLeaving) {
      await logMemberChange(saved.id);
    }

    const member = buildMemberEntries([saved], workspaceMembers)[0];

    return { success: true, member, unfilledShiftCount: futureShifts.length };
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: SHIFT_MEMBERS_SAVE_LOGIC_FUNCTION_UID,
  name: 'cs-shift-members-save',
  description:
    'Route: adds or edits a CS Shift member (Admin only). Switching a member off frees their future shifts.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: CS_SHIFT_MEMBERS_SAVE_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler,
});
