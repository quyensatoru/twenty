import { SPECIAL_DAY_QUERY_LIMIT } from '../../constants/query-limits';
import { SPECIAL_DAY_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type SpecialDayRow } from '../../types/special-day-row';

// Active and inactive, newest date last. Settings shows the whole table.
export const listAllSpecialDays = async (
  client: ApiClient,
): Promise<SpecialDayRow[]> => {
  const { specialDays } = (await client.query({
    specialDays: {
      __args: {
        orderBy: [{ date: 'AscNullsLast' }],
        first: SPECIAL_DAY_QUERY_LIMIT,
      },
      edges: { node: SPECIAL_DAY_SELECTION },
    },
  })) as { specialDays: Connection<SpecialDayRow> };

  return (specialDays?.edges ?? []).map((edge) => edge.node);
};
