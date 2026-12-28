import {
  BONUS_CONFIG_DEFAULTS,
  BONUS_CONFIG_MONTHLY_DEFAULTS,
} from '../constants/bonus-config-defaults';
import { type BonusConfig, type BonusConfigPatch } from '../types/bonus-config';

type MonthPatch = { month: string; patch: BonusConfigPatch };

// A month without its own change uses the nearest earlier one. In the same
// month, what a manager saved wins over the built-in figures.
export const resolveBonusConfig = (
  month: string,
  storedPatches: MonthPatch[],
): BonusConfig =>
  [
    ...BONUS_CONFIG_MONTHLY_DEFAULTS.map((entry) => ({ ...entry, order: 0 })),
    ...storedPatches.map((entry) => ({ ...entry, order: 1 })),
  ]
    .filter((entry) => entry.month <= month)
    .sort(
      (left, right) =>
        left.month.localeCompare(right.month) || left.order - right.order,
    )
    .reduce<BonusConfig>((config, { patch }) => ({ ...config, ...patch }), {
      ...BONUS_CONFIG_DEFAULTS,
    });
