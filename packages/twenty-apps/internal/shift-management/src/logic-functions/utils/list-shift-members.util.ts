import { MEMBER_QUERY_LIMIT } from '../../constants/query-limits';
import { SHIFT_MEMBER_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftMemberRow } from '../../types/shift-member-row';

// Active and inactive rows alike; a caller that only wants the active ones
// filters, and the notification planner needs the inactive ones to tell a
// member who left from a workspace admin who never had a row.
export const listShiftMembers = async (
  client: ApiClient,
): Promise<ShiftMemberRow[]> => {
  const { shiftMembers } = (await client.query({
    shiftMembers: {
      __args: {
        orderBy: [{ createdAt: 'AscNullsLast' }],
        first: MEMBER_QUERY_LIMIT,
      },
      edges: { node: SHIFT_MEMBER_SELECTION },
    },
  })) as { shiftMembers: Connection<ShiftMemberRow> };

  return (shiftMembers?.edges ?? []).map((edge) => edge.node);
};
