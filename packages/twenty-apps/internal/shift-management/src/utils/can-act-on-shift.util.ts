// Check-in and check-out are the shift owner's own punch (spec 2.2). A manager
// or admin changes someone else's attendance through the attendance edit, which
// is logged as theirs. An unassigned shift belongs to nobody.
export const canActOnShift = ({
  access,
  shiftMemberId,
}: {
  access: { workspaceMemberId: string };
  shiftMemberId: string | null;
}): boolean => shiftMemberId === access.workspaceMemberId;
