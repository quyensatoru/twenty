import { SHIFT_REQUEST_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type ShiftRequestRow } from '../../types/shift-request-row';

export const updateShiftRequest = async (
  client: ApiClient,
  requestId: string,
  data: Record<string, unknown>,
): Promise<ShiftRequestRow> => {
  const { updateShiftRequest: updated } = (await client.mutation({
    updateShiftRequest: {
      __args: { id: requestId, data },
      ...SHIFT_REQUEST_SELECTION,
    },
  })) as { updateShiftRequest: ShiftRequestRow };

  return updated;
};
