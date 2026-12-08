export type ShiftMemberRow = {
  id: string;
  // workspaceMember id, through the relation's join column.
  memberId: string | null;
  memberRole: string;
  crispName: string | null;
  mattermostUserId: string | null;
  isActive: boolean;
  leftAt: string | null;
};
