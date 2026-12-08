import { SHIFT_MEMBER_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftMemberRow } from '../../types/shift-member-row';

// An inactive row counts as no row, so it is filtered out here; a member with
// two active rows (routes upsert by lookup, nothing enforces uniqueness) gets
// the oldest one.
export const fetchShiftMember = async (
  client: ApiClient,
  workspaceMemberId: string,
): Promise<ShiftMemberRow | null> => {
  const { shiftMembers } = (await client.query({
    shiftMembers: {
      __args: {
        filter: {
          and: [
            { memberId: { eq: workspaceMemberId } },
            { isActive: { eq: true } },
          ],
        },
        orderBy: [{ createdAt: 'AscNullsLast' }],
        first: 1,
      },
      edges: { node: SHIFT_MEMBER_SELECTION },
    },
  })) as { shiftMembers: Connection<ShiftMemberRow> };

  return shiftMembers?.edges?.[0]?.node ?? null;
};
