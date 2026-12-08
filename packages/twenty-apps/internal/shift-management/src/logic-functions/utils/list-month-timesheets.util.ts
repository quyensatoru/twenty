import { MONTHLY_TIMESHEET_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type MonthlyTimesheetRow } from '../../types/monthly-timesheet-row';
import { listAllPages } from './list-all-pages.util';

// Oldest first: when a race left two rows for one member, the first is the one
// every later write updates.
export const listMonthTimesheets = (
  client: ApiClient,
  month: string,
): Promise<MonthlyTimesheetRow[]> =>
  listAllPages<MonthlyTimesheetRow>({
    client,
    queryName: 'monthlyTimesheets',
    filter: { month: { eq: month } },
    orderBy: [{ createdAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: MONTHLY_TIMESHEET_SELECTION,
  });
