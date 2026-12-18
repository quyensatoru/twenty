import {
  ROLES_BY_ACCESS_LEVEL,
  type ShiftRole,
} from './resolve-shift-role.util';

export type MemberWriteData = {
  memberRole: ShiftRole;
  crispName: string | null;
  mattermostUserId: string | null;
  isActive: boolean;
};

export type MemberValidation =
  | { ok: true; data: MemberWriteData }
  | { ok: false; error: string };

const isShiftRole = (value: unknown): value is ShiftRole =>
  ROLES_BY_ACCESS_LEVEL.READ.some((role) => role === value);

// Undefined and null both mean "no identity"; blank text is stored as null so a
// cleared input never leaves an empty-string link that looks set.
const readIdentity = (value: unknown): string | null | undefined => {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    return undefined;
  }

  return value.trim().length === 0 ? null : value.trim();
};

// A complete candidate; the route merges a partial update over the stored row
// first, so a new member arrives here as an empty object plus what was sent.
export const validateMemberInput = (
  candidate: Record<string, unknown>,
): MemberValidation => {
  const memberRole =
    candidate.memberRole === undefined ? 'CS' : candidate.memberRole;

  if (!isShiftRole(memberRole)) {
    return { ok: false, error: 'Role must be ADMIN, MANAGER or CS.' };
  }

  const crispName = readIdentity(candidate.crispName);
  const mattermostUserId = readIdentity(candidate.mattermostUserId);

  if (crispName === undefined) {
    return { ok: false, error: 'Chatwoot name must be text.' };
  }

  if (mattermostUserId === undefined) {
    return { ok: false, error: 'Mattermost user id must be text.' };
  }

  const isActive = candidate.isActive ?? true;

  if (typeof isActive !== 'boolean') {
    return { ok: false, error: 'Active must be true or false.' };
  }

  return {
    ok: true,
    data: { memberRole, crispName, mattermostUserId, isActive },
  };
};
