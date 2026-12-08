import { t } from 'twenty-sdk/front-component';

// '2026-11' -> 'Tháng 11/2026'
export const formatMonthHeading = (month: string): string =>
  t('Month {month}/{year}', {
    month: Number(month.slice(5, 7)),
    year: month.slice(0, 4),
  });
