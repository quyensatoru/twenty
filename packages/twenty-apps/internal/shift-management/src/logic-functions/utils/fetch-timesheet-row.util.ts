import { MONTHLY_TIMESHEET_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type MonthlyTimesheetRow } from '../../types/monthly-timesheet-row';

// Nothing enforces one row per member and month; a duplicate resolves to the
// oldest, the one every write updates.
export const fetchTimesheetRow = async (
  client: ApiClient,
  month: string,
  memberId: string,
): Promise<MonthlyTimesheetRow | null> => {
  const { monthlyTimesheets } = (await client.query({
    monthlyTimesheets: {
      __args: {
        filter: {
          and: [{ month: { eq: month } }, { memberId: { eq: memberId } }],
        },
        orderBy: [{ createdAt: 'AscNullsLast' }],
        first: 1,
      },
      edges: { node: MONTHLY_TIMESHEET_SELECTION },
    },
  })) as { monthlyTimesheets: Connection<MonthlyTimesheetRow> };

  return monthlyTimesheets?.edges?.[0]?.node ?? null;
};
