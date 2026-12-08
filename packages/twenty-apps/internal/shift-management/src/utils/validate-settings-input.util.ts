import { SHIFT_SETTING_DEFAULTS } from '../constants/shift-setting-defaults';
import { readMinutesOfDay } from './read-minutes-of-day.util';

export type SettingsPatch = Record<string, number | string | boolean | null>;

export type SettingsValidation =
  | { ok: true; data: SettingsPatch }
  | { ok: false; error: string; values?: { key: string } };

type SettingKind = 'time' | 'count' | 'switch';

const DIGITS_PATTERN = /^\d+$/;

// The kind of every rule comes from its default, so a rule added to
// SHIFT_SETTING_DEFAULTS is validated without touching this file. The only
// text rules are the three clock times.
const KIND_BY_KEY = new Map<string, SettingKind>(
  Object.entries(SHIFT_SETTING_DEFAULTS).map(([key, defaultValue]) => [
    key,
    typeof defaultValue === 'string'
      ? 'time'
      : typeof defaultValue === 'boolean'
        ? 'switch'
        : 'count',
  ]),
);

const isEmptyValue = (value: unknown): boolean =>
  value === null || (typeof value === 'string' && value.trim().length === 0);

const readCount = (value: unknown): number | null => {
  const count =
    typeof value === 'string' && DIGITS_PATTERN.test(value.trim())
      ? Number(value.trim())
      : value;

  return typeof count === 'number' && Number.isInteger(count) && count >= 0
    ? count
    : null;
};

// Only the keys present are returned; an empty value becomes null, which the
// row stores and the reader reads as "use the default". Sync cursors are not
// rules, so they are unknown keys here.
export const validateSettingsInput = (input: unknown): SettingsValidation => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: 'Settings must be an object.' };
  }

  const data: SettingsPatch = {};

  for (const [key, value] of Object.entries(input)) {
    const kind = KIND_BY_KEY.get(key);

    if (kind === undefined) {
      return { ok: false, error: 'Unknown setting: {key}.', values: { key } };
    }

    if (value === undefined) {
      continue;
    }

    if (isEmptyValue(value)) {
      data[key] = null;
      continue;
    }

    if (kind === 'time') {
      if (readMinutesOfDay(value, { allowEndOfDay: false }) === null) {
        return { ok: false, error: '{key} must be HH:mm.', values: { key } };
      }

      data[key] = value as string;
    } else if (kind === 'count') {
      const count = readCount(value);

      if (count === null) {
        return {
          ok: false,
          error: '{key} must be a non-negative whole number.',
          values: { key },
        };
      }

      data[key] = count;
    } else {
      if (typeof value !== 'boolean') {
        return {
          ok: false,
          error: '{key} must be true or false.',
          values: { key },
        };
      }

      data[key] = value;
    }
  }

  return { ok: true, data };
};
