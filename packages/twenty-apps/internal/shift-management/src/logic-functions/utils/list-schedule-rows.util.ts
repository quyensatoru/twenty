import {
  SCHEDULE_SHIFT_SELECTION,
  SHIFT_SELECTION,
} from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type ScheduleShiftRow } from '../../types/schedule-shift-row';
import { type ShiftRow } from '../../types/shift-row';
import { listAllPages } from './list-all-pages.util';

// Every segment of the team between two ICT days, whatever its status, with
// every column the open-segment rules read: a month of rows passes one page,
// so this pages.
export const listScheduleRows = (
  client: ApiClient,
  fromDate: string,
  toDate: string,
  extraFilters: Record<string, unknown>[] = [],
): Promise<ShiftRow[]> =>
  listAllPages<ShiftRow>({
    client,
    queryName: 'shifts',
    filter: {
      and: [
        { date: { gte: fromDate } },
        { date: { lte: toDate } },
        ...extraFilters,
      ],
    },
    orderBy: [
      { date: 'AscNullsLast' },
      { startTime: 'AscNullsLast' },
      { id: 'AscNullsLast' },
    ],
    selection: SHIFT_SELECTION,
  });

// Late cancels a manager may not have seen yet; the banner filter decides.
export const listLateCancelRows = (
  client: ApiClient,
  fromDate: string,
): Promise<ScheduleShiftRow[]> =>
  listAllPages<ScheduleShiftRow>({
    client,
    queryName: 'shifts',
    filter: {
      and: [{ isLateCancel: { eq: true } }, { date: { gte: fromDate } }],
    },
    orderBy: [{ date: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: SCHEDULE_SHIFT_SELECTION,
  });
