import { type ApiClient } from '../../types/api-client';
import { type SpecialDayRow } from '../../types/special-day-row';
import { resolveRateMultiplier } from '../../utils/resolve-rate-multiplier.util';
import { getMonthOfIctDate } from '../../utils/timesheet-month.util';
import { isMonthLocked } from './is-month-locked.util';
import { listShiftsInRange } from './list-shifts-in-range.util';
import { updateShift } from './update-shift.util';

type RateStampRow = { id: string; rateMultiplier: number | null };

// Rows keep the holiday rate they were written with for display; after a
// holiday changes, the rows of its dates are brought in line. A locked month
// keeps what it was paid at.
export const restampHolidayRates = async ({
  client,
  dates,
  holidays,
}: {
  client: ApiClient;
  dates: string[];
  holidays: SpecialDayRow[];
}): Promise<number> => {
  const activeHolidays = holidays.filter((holiday) => holiday.isActive);
  let restampedCount = 0;

  for (const date of new Set(dates)) {
    if (await isMonthLocked(client, getMonthOfIctDate(date))) {
      continue;
    }

    const multiplier = resolveRateMultiplier(activeHolidays, date);
    const stamp = multiplier > 1 ? multiplier : null;
    const rows = await listShiftsInRange<RateStampRow>({
      client,
      fromDate: date,
      toDate: date,
      selection: { id: true, rateMultiplier: true },
    });

    for (const row of rows) {
      if ((row.rateMultiplier ?? null) === stamp) {
        continue;
      }

      await updateShift(client, row.id, { rateMultiplier: stamp });
      restampedCount += 1;
    }
  }

  return restampedCount;
};
