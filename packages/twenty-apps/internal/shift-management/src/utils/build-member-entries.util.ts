import { type SettingsMemberEntry } from '../types/settings-member-entry';
import { type ShiftMember } from '../types/shift-member';
import { type ShiftMemberRow } from '../types/shift-member-row';
import { buildMemberWarnings } from './build-member-warnings.util';
import { findMattermostLinkOwner } from './find-mattermost-link-owner.util';

// members-save refuses a new duplicate Mattermost link; the warning surfaces
// one that existed before that check.
export const buildMemberEntries = (
  rows: ShiftMemberRow[],
  workspaceMembers: ShiftMember[],
): SettingsMemberEntry[] =>
  rows.map((row) => {
    const workspaceMember = workspaceMembers.find(
      (candidate) => candidate.id === row.memberId,
    );
    const isDuplicateLink =
      row.isActive &&
      findMattermostLinkOwner(rows, {
        mattermostUserId: row.mattermostUserId,
        workspaceMemberId: row.memberId,
      }) !== null;

    return {
      ...row,
      name: workspaceMember?.name ?? null,
      email: workspaceMember?.email ?? null,
      warnings: [
        ...buildMemberWarnings(row),
        ...(isDuplicateLink ? (['DUPLICATE_MATTERMOST'] as const) : []),
      ],
    };
  });
