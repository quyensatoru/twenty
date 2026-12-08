import { type ShiftSettings } from './shift-settings';

// The stored row: a column left empty falls back to SHIFT_SETTING_DEFAULTS.
export type ShiftSettingRow = {
  id: string;
  crispCursorAt: string | null;
  crispCursorId: string | null;
  crispSyncedAt: string | null;
} & { [TKey in keyof ShiftSettings]: ShiftSettings[TKey] | null };
