import { BONUS_CONFIG_MONTHLY_DEFAULTS } from '../constants/bonus-config-defaults';
import {
  type BonusConfig,
  type BonusConfigAmounts,
  type BonusConfigPatch,
} from '../types/bonus-config';
import {
  type PerformanceKpiMonth,
  type PerformanceReviewRate,
  type PerformanceRules,
} from '../types/performance';
import { resolveBonusConfig } from './resolve-bonus-config.util';
import { addMonthsToMonthValue } from './shift-calendar.util';

type MonthPatch = { month: string; patch: BonusConfigPatch };

// Sorts before every real month: the amounts used before any change.
const FIRST_MONTH = '0000-01';

const hasKpi = (config: BonusConfig): boolean =>
  config.kpiBloy !== null ||
  config.kpiMida !== null ||
  config.kpiFraud !== null;

const listChangeMonths = (patches: MonthPatch[]): string[] =>
  [
    ...new Set(
      [...BONUS_CONFIG_MONTHLY_DEFAULTS, ...patches].map(({ month }) => month),
    ),
  ].sort();

const buildKpiMonths = (
  month: string,
  patches: MonthPatch[],
): PerformanceKpiMonth[] => {
  const changeMonths = listChangeMonths(patches);
  const firstMonth = changeMonths.find((entry) =>
    hasKpi(resolveBonusConfig(entry, patches)),
  );
  const lastMonth = [...changeMonths, month].sort()[changeMonths.length];
  const kpiMonths: PerformanceKpiMonth[] = [];

  for (
    let entry = firstMonth;
    entry !== undefined && entry <= lastMonth;
    entry = addMonthsToMonthValue(entry, 1)
  ) {
    const { kpiBloy, kpiMida, kpiFraud } = resolveBonusConfig(entry, patches);

    kpiMonths.unshift({ month: entry, kpiBloy, kpiMida, kpiFraud });
  }

  return kpiMonths;
};

const buildReviewRates = (patches: MonthPatch[]): PerformanceReviewRate[] =>
  [null, ...listChangeMonths(patches)].reduce<PerformanceReviewRate[]>(
    (rates, fromMonth) => {
      const config = resolveBonusConfig(fromMonth ?? FIRST_MONTH, patches);
      const rate = {
        fromMonth,
        shortAmount: config.reviewShortAmount,
        mediumAmount: config.reviewMediumAmount,
        longAmount: config.reviewLongAmount,
      };
      const previous = rates[rates.length - 1];

      return previous !== undefined &&
        previous.shortAmount === rate.shortAmount &&
        previous.mediumAmount === rate.mediumAmount &&
        previous.longAmount === rate.longAmount
        ? rates
        : [...rates, rate];
    },
    [],
  );

// The rules page reads the figures the calculator uses, so the two never part.
export const buildPerformanceRules = (
  month: string,
  patches: MonthPatch[],
): Omit<PerformanceRules, 'canManage'> => {
  const amounts: BonusConfigAmounts & Partial<BonusConfig> = {
    ...resolveBonusConfig(month, patches),
  };

  // Who is a BC is for managers only.
  delete amounts.bcMemberIds;

  return {
    month,
    amounts,
    kpiMonths: buildKpiMonths(month, patches),
    reviewRates: buildReviewRates(patches),
  };
};
