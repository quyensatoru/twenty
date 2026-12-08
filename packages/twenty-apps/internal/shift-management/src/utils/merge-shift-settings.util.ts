import { SHIFT_SETTING_DEFAULTS } from '../constants/shift-setting-defaults';
import { type ShiftSettingRow } from '../types/shift-setting-row';
import { type ShiftSettings } from '../types/shift-settings';

const SETTING_KEYS = Object.keys(
  SHIFT_SETTING_DEFAULTS,
) as (keyof ShiftSettings)[];

// A stored 0 or false is a real choice, but an empty string is a cleared text
// box, so it falls back like null does.
export const mergeShiftSettings = (
  row: Partial<ShiftSettingRow> | null,
): ShiftSettings => {
  const merged: Record<string, number | string | boolean> = {};

  for (const key of SETTING_KEYS) {
    const stored = row?.[key];

    merged[key] =
      stored === null || stored === undefined || stored === ''
        ? SHIFT_SETTING_DEFAULTS[key]
        : stored;
  }

  return merged as ShiftSettings;
};
