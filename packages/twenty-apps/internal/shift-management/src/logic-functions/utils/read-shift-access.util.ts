import { type ShiftMemberRow } from '../../types/shift-member-row';
import {
  type ShiftAccessLevel,
  type ShiftRole,
  resolveShiftRole,
  roleMeetsAccessLevel,
} from '../../utils/resolve-shift-role.util';
import { createAppClient } from './create-app-client.util';
import { fetchShiftMember } from './fetch-shift-member.util';
import {
  forbidden,
  type LogicFunctionHttpResponse,
} from './http-response.util';
import { readActor } from './read-actor.util';

export type ShiftAccess = {
  workspaceMemberId: string;
  role: ShiftRole;
  // Null for a workspace admin who has no active row.
  member: ShiftMemberRow | null;
};

// The first call of every route. A result that is an HTTP response is the 403
// and the route returns it as is; anything else is the caller's access.
export const readShiftAccess = async (
  context: { workspaceMemberId: string | null },
  level: ShiftAccessLevel,
): Promise<ShiftAccess | LogicFunctionHttpResponse> => {
  const actor = await readActor(context.workspaceMemberId);

  if (actor.workspaceMemberId === null) {
    return forbidden('You do not have access to CS Shift.');
  }

  const member = await fetchShiftMember(
    createAppClient(),
    actor.workspaceMemberId,
  );
  const role = resolveShiftRole({
    permissionFlags: actor.permissionFlags,
    member,
  });

  if (role === null) {
    return forbidden('You do not have access to CS Shift.');
  }

  if (!roleMeetsAccessLevel(role, level)) {
    return forbidden('You do not have permission to do this.');
  }

  return { workspaceMemberId: actor.workspaceMemberId, role, member };
};
