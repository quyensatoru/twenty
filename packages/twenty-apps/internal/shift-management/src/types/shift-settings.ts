import { type SHIFT_SETTING_DEFAULTS } from '../constants/shift-setting-defaults';

type WidenLiteral<TValue> = TValue extends number
  ? number
  : TValue extends string
    ? string
    : TValue extends boolean
      ? boolean
      : TValue;

// The merged settings: every key the defaults know, never null.
export type ShiftSettings = {
  -readonly [TKey in keyof typeof SHIFT_SETTING_DEFAULTS]: WidenLiteral<
    (typeof SHIFT_SETTING_DEFAULTS)[TKey]
  >;
};
