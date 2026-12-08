import { type ShiftMemberRow } from '../types/shift-member-row';

// `!shift` punches as the active member who owns the Mattermost id, so one id
// on two active members would punch attendance for the wrong person. Rows of
// the same workspace member (an old inactive row next to the active one) are
// the same person and do not count.
export const findMattermostLinkOwner = (
  rows: Pick<
    ShiftMemberRow,
    'id' | 'memberId' | 'mattermostUserId' | 'isActive'
  >[],
  {
    mattermostUserId,
    workspaceMemberId,
  }: { mattermostUserId: string | null; workspaceMemberId: string | null },
): Pick<ShiftMemberRow, 'id' | 'memberId'> | null => {
  const linkedId = mattermostUserId?.trim() ?? '';

  if (linkedId.length === 0) {
    return null;
  }

  return (
    rows.find(
      (row) =>
        row.isActive &&
        row.memberId !== workspaceMemberId &&
        row.mattermostUserId?.trim() === linkedId,
    ) ?? null
  );
};
