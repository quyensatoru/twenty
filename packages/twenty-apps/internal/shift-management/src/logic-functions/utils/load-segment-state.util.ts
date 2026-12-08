import { SHIFT_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type ShiftRequestRow } from '../../types/shift-request-row';
import { type ShiftRow } from '../../types/shift-row';
import { listShiftRequests } from './list-shift-requests.util';
import { listShiftsInRange } from './list-shifts-in-range.util';

export type SegmentState = {
  rows: ShiftRow[];
  leaves: ShiftRequestRow[];
  pendingClaims: ShiftRequestRow[];
};

// The leaves the rows point at and every pending claim.
export const loadSegmentRequests = async (
  client: ApiClient,
  rows: Pick<ShiftRow, 'requestId'>[],
): Promise<Omit<SegmentState, 'rows'>> => {
  const requestIds = [
    ...new Set(
      rows.flatMap((row) => (row.requestId === null ? [] : [row.requestId])),
    ),
  ];
  const [leaves, pendingClaims] = await Promise.all([
    requestIds.length === 0
      ? Promise.resolve([])
      : listShiftRequests(client, [
          { id: { in: requestIds } },
          { requestType: { eq: 'LEAVE' } },
        ]),
    listShiftRequests(client, [
      { requestType: { eq: 'CLAIM' } },
      { status: { eq: 'PENDING' } },
    ]),
  ]);

  return { leaves, pendingClaims };
};

// Every row of the days (any member, any status), the leaves those rows point
// at and every pending claim: what deciding who may take which hours needs.
// Read again right before a write, it is the edge-15 re-check.
export const loadSegmentState = async ({
  client,
  fromDate,
  toDate,
}: {
  client: ApiClient;
  fromDate: string;
  toDate: string;
}): Promise<SegmentState> => {
  const rows = await listShiftsInRange<ShiftRow>({
    client,
    fromDate,
    toDate,
    selection: SHIFT_SELECTION,
  });

  return { rows, ...(await loadSegmentRequests(client, rows)) };
};
