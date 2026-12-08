import { TIMESHEET_SHIFT_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type TimesheetShiftRow } from '../../types/timesheet-shift-row';
import { getMonthInstantRange } from '../../utils/timesheet-month.util';
import { listAllPages } from './list-all-pages.util';

// Segments that start inside the ICT month, by the absolute `startsAt`: a
// legacy row without one never matches.
export const listMonthShifts = ({
  client,
  month,
  memberId,
}: {
  client: ApiClient;
  month: string;
  memberId?: string;
}): Promise<TimesheetShiftRow[]> => {
  const { startsAt, endsAt } = getMonthInstantRange(month);

  return listAllPages<TimesheetShiftRow>({
    client,
    queryName: 'shifts',
    filter: {
      and: [
        { startsAt: { gte: startsAt } },
        { startsAt: { lt: endsAt } },
        ...(memberId === undefined ? [] : [{ memberId: { eq: memberId } }]),
      ],
    },
    orderBy: [{ startsAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: TIMESHEET_SHIFT_SELECTION,
  });
};
