import { SHIFT_MEMBER_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftMemberRow } from '../../types/shift-member-row';

// Inactive rows come back too: the command tells a member who left from an
// account that was never linked. A handful is plenty, since nothing enforces
// that one Mattermost id sits on one row only.
const MATTERMOST_USER_MATCH_LIMIT = 10;

export const listShiftMembersByMattermostUser = async (
  client: ApiClient,
  mattermostUserId: string,
): Promise<ShiftMemberRow[]> => {
  const { shiftMembers } = (await client.query({
    shiftMembers: {
      __args: {
        filter: { mattermostUserId: { eq: mattermostUserId } },
        orderBy: [{ createdAt: 'AscNullsLast' }],
        first: MATTERMOST_USER_MATCH_LIMIT,
      },
      edges: { node: SHIFT_MEMBER_SELECTION },
    },
  })) as { shiftMembers: Connection<ShiftMemberRow> };

  return (shiftMembers?.edges ?? []).map((edge) => edge.node);
};
