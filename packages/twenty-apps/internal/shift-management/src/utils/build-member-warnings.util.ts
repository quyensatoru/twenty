import { type ShiftMemberRow } from '../types/shift-member-row';

export type MemberWarning =
  | 'NO_CRISP_NAME'
  | 'NO_MATTERMOST'
  | 'DUPLICATE_MATTERMOST';

const isBlank = (value: string | null): boolean =>
  value === null || value.trim().length === 0;

// Settings shows these on the member row (edges 6 and 23). A member who left
// has nothing to fix.
export const buildMemberWarnings = (
  member: Pick<ShiftMemberRow, 'crispName' | 'mattermostUserId' | 'isActive'>,
): MemberWarning[] => {
  if (!member.isActive) {
    return [];
  }

  return [
    ...(isBlank(member.crispName) ? (['NO_CRISP_NAME'] as const) : []),
    ...(isBlank(member.mattermostUserId) ? (['NO_MATTERMOST'] as const) : []),
  ];
};
