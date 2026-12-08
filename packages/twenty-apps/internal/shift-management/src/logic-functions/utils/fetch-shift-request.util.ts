import { SHIFT_REQUEST_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftRequestRow } from '../../types/shift-request-row';

export const fetchShiftRequest = async (
  client: ApiClient,
  requestId: string,
): Promise<ShiftRequestRow | null> => {
  const { shiftRequests } = (await client.query({
    shiftRequests: {
      __args: { filter: { id: { eq: requestId } }, first: 1 },
      edges: { node: SHIFT_REQUEST_SELECTION },
    },
  })) as { shiftRequests: Connection<ShiftRequestRow> };

  return shiftRequests?.edges?.[0]?.node ?? null;
};
