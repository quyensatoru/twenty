import { getMonthOfIctDate } from '../../utils/timesheet-month.util';
import { type ApiClient } from '../../types/api-client';
import { isMonthLocked } from './is-month-locked.util';

// The first locked month among the dates a write would touch (edge 21).
export const findLockedMonth = async (
  client: ApiClient,
  dates: string[],
): Promise<string | null> => {
  for (const month of [...new Set(dates.map(getMonthOfIctDate))]) {
    if (await isMonthLocked(client, month)) {
      return month;
    }
  }

  return null;
};
