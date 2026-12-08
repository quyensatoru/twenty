import { SHIFT_SETTING_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftSettingRow } from '../../types/shift-setting-row';

// The stored row as it is, nulls included: a save needs to know which columns
// were empty. A second row (nothing enforces one) is ignored in favour of the
// oldest, the same one readShiftSettings reads.
export const fetchShiftSettingRow = async (
  client: ApiClient,
): Promise<ShiftSettingRow | null> => {
  const { shiftSettings } = (await client.query({
    shiftSettings: {
      __args: { orderBy: [{ createdAt: 'AscNullsLast' }], first: 1 },
      edges: { node: SHIFT_SETTING_SELECTION },
    },
  })) as { shiftSettings: Connection<ShiftSettingRow> };

  return shiftSettings?.edges?.[0]?.node ?? null;
};
