import { SHIFT_WEEK_SUBMISSION_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type ShiftWeekSubmissionRow } from '../../types/shift-week-submission-row';
import { buildWeekSubmissionName } from '../../utils/build-record-names.util';

// First save creates the row; every later save moves lastSubmittedAt and
// refreshes the name.
export const recordWeekSubmission = async ({
  client,
  existing,
  weekStart,
  memberId,
  memberName,
  now,
}: {
  client: ApiClient;
  existing: ShiftWeekSubmissionRow | null;
  weekStart: string;
  memberId: string;
  memberName: string | null;
  now: Date;
}): Promise<ShiftWeekSubmissionRow> => {
  const submittedAt = now.toISOString();
  const name = buildWeekSubmissionName({ memberName, weekStart });

  if (existing === null) {
    const { createShiftWeekSubmission } = (await client.mutation({
      createShiftWeekSubmission: {
        __args: {
          data: {
            name,
            weekStart,
            memberId,
            firstSubmittedAt: submittedAt,
            lastSubmittedAt: submittedAt,
          },
        },
        ...SHIFT_WEEK_SUBMISSION_SELECTION,
      },
    })) as { createShiftWeekSubmission: ShiftWeekSubmissionRow };

    return createShiftWeekSubmission;
  }

  const { updateShiftWeekSubmission } = (await client.mutation({
    updateShiftWeekSubmission: {
      __args: {
        id: existing.id,
        data: { name, lastSubmittedAt: submittedAt },
      },
      ...SHIFT_WEEK_SUBMISSION_SELECTION,
    },
  })) as { updateShiftWeekSubmission: ShiftWeekSubmissionRow };

  return updateShiftWeekSubmission;
};
