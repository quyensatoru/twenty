import { SHIFT_WEEK_SUBMISSION_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type ShiftWeekSubmissionRow } from '../../types/shift-week-submission-row';
import { listAllPages } from './list-all-pages.util';

export const listWeekSubmissions = (
  client: ApiClient,
  weekStart: string,
): Promise<ShiftWeekSubmissionRow[]> =>
  listAllPages<ShiftWeekSubmissionRow>({
    client,
    queryName: 'shiftWeekSubmissions',
    filter: { weekStart: { eq: weekStart } },
    orderBy: [{ id: 'AscNullsLast' }],
    selection: SHIFT_WEEK_SUBMISSION_SELECTION,
  });
