import { SHIFT_SETTING_DEFAULTS } from '../../../../constants/shift-setting-defaults';
import { type FormMessage } from '../../../../types/form-message';
import { type ShiftSettings } from '../../../../types/shift-settings';
import { readMinutesOfDay } from '../../../../utils/read-minutes-of-day.util';

export type RuleKey = keyof ShiftSettings;

// Numbers and clock times are edited as text; switches stay booleans.
export type RulesForm = {
  [TKey in RuleKey]: ShiftSettings[TKey] extends boolean ? boolean : string;
};

export type RulesPatchResult =
  | { ok: true; patch: Partial<Record<RuleKey, number | string | boolean>> }
  | { ok: false; errors: Partial<Record<RuleKey, FormMessage>> };

const RULE_KEYS = Object.keys(SHIFT_SETTING_DEFAULTS) as RuleKey[];

const WHOLE_NUMBER_PATTERN = /^\d+$/;

export const buildRulesForm = (settings: ShiftSettings): RulesForm =>
  Object.fromEntries(
    RULE_KEYS.map((key) => {
      const value = settings[key];

      return [key, typeof value === 'boolean' ? value : String(value)];
    }),
  ) as RulesForm;

export const isRulesFormChanged = (
  form: RulesForm,
  settings: ShiftSettings,
): boolean => {
  const saved = buildRulesForm(settings);

  return RULE_KEYS.some((key) => form[key] !== saved[key]);
};

const readFieldValue = (
  key: RuleKey,
  value: string | boolean,
): { value: number | string | boolean } | { error: FormMessage } => {
  const defaultValue = SHIFT_SETTING_DEFAULTS[key];

  if (typeof defaultValue === 'boolean') {
    return { value };
  }

  const text = String(value).trim();

  if (typeof defaultValue === 'string') {
    return readMinutesOfDay(text, { allowEndOfDay: false }) === null
      ? { error: { message: 'Enter a time as HH:mm.' } }
      : { value: text };
  }

  return WHOLE_NUMBER_PATTERN.test(text)
    ? { value: Number(text) }
    : { error: { message: 'Enter a whole number, 0 or more.' } };
};

// Only changed rules go in the patch, so a save never rewrites a rule someone
// else changed meanwhile. The two pairs are checked together because the
// server stores each rule on its own and would accept a min above the max.
export const readRulesPatch = (
  form: RulesForm,
  settings: ShiftSettings,
): RulesPatchResult => {
  const values: Partial<Record<RuleKey, number | string | boolean>> = {};
  const errors: Partial<Record<RuleKey, FormMessage>> = {};

  for (const key of RULE_KEYS) {
    const outcome = readFieldValue(key, form[key]);

    if ('error' in outcome) {
      errors[key] = outcome.error;
    } else {
      values[key] = outcome.value;
    }
  }

  const { weekendShiftsMin, weekendShiftsMax } = values;

  if (
    typeof weekendShiftsMin === 'number' &&
    typeof weekendShiftsMax === 'number' &&
    weekendShiftsMax < weekendShiftsMin
  ) {
    errors.weekendShiftsMax = {
      message: 'Must be at least the minimum ({minimum}).',
      values: { minimum: weekendShiftsMin },
    };
  }

  const { slowReplyMinutes, verySlowReplyMinutes } = values;

  if (
    typeof slowReplyMinutes === 'number' &&
    typeof verySlowReplyMinutes === 'number' &&
    verySlowReplyMinutes <= slowReplyMinutes
  ) {
    errors.verySlowReplyMinutes = {
      message: 'Must be above the slow reply threshold ({minutes} minutes).',
      values: { minutes: slowReplyMinutes },
    };
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    patch: Object.fromEntries(
      RULE_KEYS.flatMap((key) =>
        values[key] === settings[key] ? [] : [[key, values[key]]],
      ),
    ),
  };
};
