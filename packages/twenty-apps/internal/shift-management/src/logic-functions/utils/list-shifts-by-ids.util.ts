import { SHIFT_QUERY_LIMIT } from '../../constants/query-limits';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';

export const listShiftsByIds = async <TRow>({
  client,
  shiftIds,
  selection,
}: {
  client: ApiClient;
  shiftIds: string[];
  selection: Record<string, boolean>;
}): Promise<TRow[]> => {
  const distinctIds = [...new Set(shiftIds)];

  if (distinctIds.length === 0) {
    return [];
  }

  const { shifts } = (await client.query({
    shifts: {
      __args: {
        filter: { id: { in: distinctIds } },
        first: Math.min(distinctIds.length, SHIFT_QUERY_LIMIT),
      },
      edges: { node: selection },
    },
  })) as { shifts: Connection<TRow> };

  return (shifts?.edges ?? []).map((edge) => edge.node);
};
