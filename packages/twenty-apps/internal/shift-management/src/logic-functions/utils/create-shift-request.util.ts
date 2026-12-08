import { SHIFT_REQUEST_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type ShiftRequestRow } from '../../types/shift-request-row';

export const createShiftRequest = async (
  client: ApiClient,
  data: Record<string, unknown>,
): Promise<ShiftRequestRow> => {
  const { createShiftRequest: created } = (await client.mutation({
    createShiftRequest: {
      __args: { data },
      ...SHIFT_REQUEST_SELECTION,
    },
  })) as { createShiftRequest: ShiftRequestRow };

  return created;
};
