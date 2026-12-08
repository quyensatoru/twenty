import { type FormMessage } from '../../../../types/form-message';
import { type SettingsMemberEntry } from '../../../../types/settings-member-entry';
import { type SettingsTemplate } from '../../../../types/settings-overview';
import { type ShiftMember } from '../../../../types/shift-member';
import { findMattermostLinkOwner } from '../../../../utils/find-mattermost-link-owner.util';
import { type ShiftRole } from '../../../../utils/resolve-shift-role.util';

export type MemberForm = {
  memberId: string;
  role: ShiftRole;
  crispName: string;
  mattermostUserId: string;
  isActive: boolean;
};

export type MemberPayload = {
  memberId: string;
  memberRole: ShiftRole;
  crispName: string;
  mattermostUserId: string;
  isActive: boolean;
};

export type MemberPayloadResult =
  | { ok: true; payload: MemberPayload }
  | { ok: false; error: FormMessage };

const isShiftRole = (value: string): value is ShiftRole =>
  value === 'ADMIN' || value === 'MANAGER' || value === 'CS';

export const buildMemberForm = (
  entry: SettingsMemberEntry | null,
): MemberForm => ({
  memberId: entry?.memberId ?? '',
  role:
    entry !== null && isShiftRole(entry.memberRole) ? entry.memberRole : 'CS',
  crispName: entry?.crispName ?? '',
  mattermostUserId: entry?.mattermostUserId ?? '',
  isActive: entry?.isActive ?? true,
});

export const readMemberDisplayName = (
  member: Pick<SettingsMemberEntry, 'name' | 'email' | 'memberId' | 'id'>,
): string => member.name ?? member.email ?? member.memberId ?? member.id;

// The other active member who already holds this Mattermost id, if any.
export const findMattermostDuplicate = (
  members: SettingsMemberEntry[],
  {
    mattermostUserId,
    workspaceMemberId,
  }: { mattermostUserId: string | null; workspaceMemberId: string | null },
): SettingsMemberEntry | null => {
  const owner = findMattermostLinkOwner(members, {
    mattermostUserId,
    workspaceMemberId,
  });

  return owner === null
    ? null
    : (members.find((member) => member.id === owner.id) ?? null);
};

// The route refuses the same duplicate; checking here names the owner before
// the round trip.
export const readMemberPayload = (
  form: MemberForm,
  members: SettingsMemberEntry[],
): MemberPayloadResult => {
  if (form.memberId.length === 0) {
    return { ok: false, error: { message: 'Choose a workspace member.' } };
  }

  const mattermostUserId = form.mattermostUserId.trim();
  const duplicate = form.isActive
    ? findMattermostDuplicate(members, {
        mattermostUserId,
        workspaceMemberId: form.memberId,
      })
    : null;

  if (duplicate !== null) {
    return {
      ok: false,
      error: {
        message: 'This Mattermost user id is already linked to {name}.',
        values: { name: readMemberDisplayName(duplicate) },
      },
    };
  }

  return {
    ok: true,
    payload: {
      memberId: form.memberId,
      memberRole: form.role,
      crispName: form.crispName.trim(),
      mattermostUserId,
      isActive: form.isActive,
    },
  };
};

// members-save reuses a row that exists (even a left one), so only people with
// no row at all are offered for "add".
export const listAddableWorkspaceMembers = (
  workspaceMembers: ShiftMember[],
  members: SettingsMemberEntry[],
): ShiftMember[] =>
  workspaceMembers
    .filter(
      (workspaceMember) =>
        !members.some((member) => member.memberId === workspaceMember.id),
    )
    .sort((left, right) =>
      (left.name ?? left.email ?? left.id).localeCompare(
        right.name ?? right.email ?? right.id,
      ),
    );

// Active members first, then by name.
export const sortMembers = (
  members: SettingsMemberEntry[],
): SettingsMemberEntry[] =>
  [...members].sort(
    (left, right) =>
      Number(right.isActive) - Number(left.isActive) ||
      readMemberDisplayName(left).localeCompare(readMemberDisplayName(right)),
  );

// The sandbox moves a keyed row without redrawing it, so a row whose active
// state flips gets a new key and is drawn afresh in its new place.
export const readMemberRowKey = (
  member: Pick<SettingsMemberEntry, 'id' | 'isActive'>,
): string => `${member.id}:${member.isActive ? 'active' : 'left'}`;

export const listMemberFixedTemplates = (
  memberId: string | null,
  templates: SettingsTemplate[],
): SettingsTemplate[] =>
  memberId === null
    ? []
    : templates
        .filter(
          (template) =>
            template.isActive &&
            template.dayKind === 'WEEKDAY' &&
            template.fixedMemberIds.includes(memberId),
        )
        .sort((left, right) => left.startTime.localeCompare(right.startTime));

// 'Xuân PNT' -> 'XP'; one word gives its first two letters.
export const readInitials = (name: string): string => {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);

  if (words.length === 0) {
    return '?';
  }

  return (
    words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[1][0]}`
  ).toUpperCase();
};
