import { CRISP_RESPONSE_WAIT_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { getMonthInstantRange } from '../../utils/timesheet-month.util';
import { listAllPages } from './list-all-pages.util';

// Only the waits a timesheet can count: slow, very slow or still unanswered
// (counted by age), not ignored, inside a shift. The month is the one of the
// customer's message.
export const listMonthWaits = ({
  client,
  month,
}: {
  client: ApiClient;
  month: string;
}): Promise<CrispResponseWaitRow[]> => {
  const { startsAt, endsAt } = getMonthInstantRange(month);

  return listAllPages<CrispResponseWaitRow>({
    client,
    queryName: 'crispResponseWaits',
    filter: {
      and: [
        { customerMessageAt: { gte: startsAt } },
        { customerMessageAt: { lt: endsAt } },
        { level: { in: ['SLOW', 'VERY_SLOW', 'PENDING'] } },
        { isOutsideShift: { eq: false } },
        { ignoredAt: { is: 'NULL' } },
      ],
    },
    orderBy: [{ customerMessageAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    selection: CRISP_RESPONSE_WAIT_SELECTION,
  });
};
