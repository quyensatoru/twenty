import { SHIFT_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type ShiftRow } from '../../types/shift-row';
import { addDaysToIsoDate } from '../../utils/shift-calendar.util';
import { getWeekStart } from '../../utils/shift-week-window.util';
import { listShiftsInRange } from './list-shifts-in-range.util';

const DAYS_PER_WEEK = 7;

// One member's rows of the week holding `date`, plus a day either side so a
// duty run across Sunday night or into Monday is seen whole.
export const listMemberWeekRows = async ({
  client,
  memberId,
  date,
}: {
  client: ApiClient;
  memberId: string;
  date: string;
}): Promise<ShiftRow[]> => {
  const weekStart = getWeekStart(date);

  return listShiftsInRange<ShiftRow>({
    client,
    fromDate: addDaysToIsoDate(weekStart, -1),
    toDate: addDaysToIsoDate(weekStart, DAYS_PER_WEEK),
    memberId,
    selection: SHIFT_SELECTION,
  });
};
