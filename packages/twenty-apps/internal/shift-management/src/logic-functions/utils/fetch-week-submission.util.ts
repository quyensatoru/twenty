import { SHIFT_WEEK_SUBMISSION_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftWeekSubmissionRow } from '../../types/shift-week-submission-row';

// Nothing enforces one row per member and week; a duplicate resolves to the
// oldest, the one every later submit updates.
export const fetchWeekSubmission = async (
  client: ApiClient,
  weekStart: string,
  memberId: string,
): Promise<ShiftWeekSubmissionRow | null> => {
  const { shiftWeekSubmissions } = (await client.query({
    shiftWeekSubmissions: {
      __args: {
        filter: {
          and: [
            { weekStart: { eq: weekStart } },
            { memberId: { eq: memberId } },
          ],
        },
        orderBy: [{ createdAt: 'AscNullsLast' }],
        first: 1,
      },
      edges: { node: SHIFT_WEEK_SUBMISSION_SELECTION },
    },
  })) as { shiftWeekSubmissions: Connection<ShiftWeekSubmissionRow> };

  return shiftWeekSubmissions?.edges?.[0]?.node ?? null;
};
