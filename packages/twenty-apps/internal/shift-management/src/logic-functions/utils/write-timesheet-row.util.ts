import { MONTHLY_TIMESHEET_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type MonthlyTimesheetRow } from '../../types/monthly-timesheet-row';

export const createTimesheetRow = async (
  client: ApiClient,
  data: Record<string, unknown>,
): Promise<MonthlyTimesheetRow> => {
  const { createMonthlyTimesheet } = (await client.mutation({
    createMonthlyTimesheet: {
      __args: { data },
      ...MONTHLY_TIMESHEET_SELECTION,
    },
  })) as { createMonthlyTimesheet: MonthlyTimesheetRow };

  return createMonthlyTimesheet;
};

export const updateTimesheetRow = async (
  client: ApiClient,
  rowId: string,
  data: Record<string, unknown>,
): Promise<MonthlyTimesheetRow> => {
  const { updateMonthlyTimesheet } = (await client.mutation({
    updateMonthlyTimesheet: {
      __args: { id: rowId, data },
      ...MONTHLY_TIMESHEET_SELECTION,
    },
  })) as { updateMonthlyTimesheet: MonthlyTimesheetRow };

  return updateMonthlyTimesheet;
};
