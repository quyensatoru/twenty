import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';

// Review focus 5 and edge 21: a month is locked as soon as any of its
// timesheet rows carries `lockedAt`. Routes that change a shift, an attendance
// fix or a timesheet figure of that month must refuse while this is true.
export const isMonthLocked = async (
  client: ApiClient,
  month: string,
): Promise<boolean> => {
  const { monthlyTimesheets } = (await client.query({
    monthlyTimesheets: {
      __args: {
        filter: {
          and: [{ month: { eq: month } }, { lockedAt: { is: 'NOT_NULL' } }],
        },
        first: 1,
      },
      edges: { node: { id: true } },
    },
  })) as { monthlyTimesheets: Connection<{ id: string }> };

  return (monthlyTimesheets?.edges ?? []).length > 0;
};
