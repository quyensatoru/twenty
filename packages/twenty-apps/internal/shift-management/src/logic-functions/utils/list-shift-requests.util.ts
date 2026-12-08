import { REQUEST_QUERY_LIMIT } from '../../constants/query-limits';
import { SHIFT_REQUEST_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftRequestRow } from '../../types/shift-request-row';

// Newest first. `clauses` are and-ed; an empty list reads every request.
export const listShiftRequests = async (
  client: ApiClient,
  clauses: Record<string, unknown>[],
): Promise<ShiftRequestRow[]> => {
  const { shiftRequests } = (await client.query({
    shiftRequests: {
      __args: {
        ...(clauses.length === 0 ? {} : { filter: { and: clauses } }),
        orderBy: [{ createdAt: 'DescNullsLast' }],
        first: REQUEST_QUERY_LIMIT,
      },
      edges: { node: SHIFT_REQUEST_SELECTION },
    },
  })) as { shiftRequests: Connection<ShiftRequestRow> };

  return (shiftRequests?.edges ?? []).map((edge) => edge.node);
};
