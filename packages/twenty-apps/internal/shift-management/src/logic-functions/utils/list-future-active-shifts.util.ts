import { SHIFT_QUERY_LIMIT } from '../../constants/query-limits';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftRow } from '../../types/shift-row';
import { isFutureActiveShift } from '../../utils/is-future-active-shift.util';

export type FutureActiveShift = Pick<
  ShiftRow,
  'id' | 'status' | 'startsAt' | 'memberId' | 'date' | 'templateCode'
>;

// Shifts that start at or after `now` and are not settled, for one member or
// one template. The status rule lives in isFutureActiveShift; the query only
// narrows by owner and start so the rest of the table is never read.
export const listFutureActiveShifts = async ({
  client,
  now,
  memberId,
  shiftTemplateId,
}: {
  client: ApiClient;
  now: Date;
  memberId?: string;
  shiftTemplateId?: string;
}): Promise<FutureActiveShift[]> => {
  const { shifts } = (await client.query({
    shifts: {
      __args: {
        filter: {
          and: [
            { startsAt: { gte: now.toISOString() } },
            ...(memberId === undefined ? [] : [{ memberId: { eq: memberId } }]),
            ...(shiftTemplateId === undefined
              ? []
              : [{ shiftTemplateId: { eq: shiftTemplateId } }]),
          ],
        },
        orderBy: [{ startsAt: 'AscNullsLast' }],
        first: SHIFT_QUERY_LIMIT,
      },
      edges: {
        node: {
          id: true,
          status: true,
          startsAt: true,
          memberId: true,
          date: true,
          templateCode: true,
        },
      },
    },
  })) as { shifts: Connection<FutureActiveShift> };

  return (shifts?.edges ?? [])
    .map((edge) => edge.node)
    .filter((shift) => isFutureActiveShift(shift, now));
};
