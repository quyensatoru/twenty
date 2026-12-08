import { SHIFT_SETTING_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftSettingRow } from '../../types/shift-setting-row';
import { type ShiftSettings } from '../../types/shift-settings';
import { mergeShiftSettings } from '../../utils/merge-shift-settings.util';

// A missing row is normal on a fresh install; the defaults stand in until the
// seed (or the first settings save) creates it.
export const readShiftSettings = async (
  client: ApiClient,
): Promise<ShiftSettings> => {
  const { shiftSettings } = (await client.query({
    shiftSettings: {
      __args: { orderBy: [{ createdAt: 'AscNullsLast' }], first: 1 },
      edges: { node: SHIFT_SETTING_SELECTION },
    },
  })) as { shiftSettings: Connection<ShiftSettingRow> };

  return mergeShiftSettings(shiftSettings?.edges?.[0]?.node ?? null);
};
