import { type ShiftMemberRow } from '../types/shift-member-row';

export type ShiftRole = 'ADMIN' | 'MANAGER' | 'CS';

// READ: any role. MANAGE: ADMIN and MANAGER. SETTINGS_WRITE: ADMIN only.
export type ShiftAccessLevel = 'READ' | 'MANAGE' | 'SETTINGS_WRITE';

// An app cannot read role flags, so a workspace admin is recognised by the
// permission flag that lets them grant themselves any access anyway.
const WORKSPACE_ADMIN_PERMISSION_FLAG = 'WORKSPACE_MEMBERS';

export const ROLES_BY_ACCESS_LEVEL: Record<
  ShiftAccessLevel,
  readonly ShiftRole[]
> = {
  READ: ['ADMIN', 'MANAGER', 'CS'],
  MANAGE: ['ADMIN', 'MANAGER'],
  SETTINGS_WRITE: ['ADMIN'],
};

const isShiftRole = (value: string): value is ShiftRole =>
  value === 'ADMIN' || value === 'MANAGER' || value === 'CS';

// An active row decides the role, even for a workspace admin who works as a
// CS. A workspace admin without one is ADMIN, so the first CS Shift admin can
// bootstrap the member list. Everyone else needs an active row.
export const resolveShiftRole = ({
  permissionFlags,
  member,
}: {
  permissionFlags: string[];
  member: Pick<ShiftMemberRow, 'memberRole' | 'isActive'> | null;
}): ShiftRole | null => {
  if (member !== null && member.isActive && isShiftRole(member.memberRole)) {
    return member.memberRole;
  }

  return permissionFlags.includes(WORKSPACE_ADMIN_PERMISSION_FLAG)
    ? 'ADMIN'
    : null;
};

export const roleMeetsAccessLevel = (
  role: ShiftRole,
  level: ShiftAccessLevel,
): boolean => ROLES_BY_ACCESS_LEVEL[level].includes(role);
