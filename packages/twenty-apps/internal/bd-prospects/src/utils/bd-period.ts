export type BdPeriodType = 'week' | 'month';

export type BdPeriod = { start: string; end: string; label: string };

const DAY_MS = 24 * 60 * 60 * 1000;
// The BD team reports on Vietnam time, which has no daylight saving.
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

const formatDay = (date: Date) =>
  `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

const toInstant = (vietnamTime: number) =>
  new Date(vietnamTime - VIETNAM_OFFSET_MS).toISOString();

// `end` is exclusive. Offset 0 is the current period, -1 the one before.
export const getBdPeriod = (
  type: BdPeriodType,
  offset: number,
  now: Date,
): BdPeriod => {
  const vietnamNow = new Date(now.getTime() + VIETNAM_OFFSET_MS);
  const year = vietnamNow.getUTCFullYear();
  const month = vietnamNow.getUTCMonth();

  if (type === 'month') {
    const start = Date.UTC(year, month + offset, 1);
    const startDate = new Date(start);

    return {
      start: toInstant(start),
      end: toInstant(Date.UTC(year, month + offset + 1, 1)),
      label: `${String(startDate.getUTCMonth() + 1).padStart(2, '0')}/${startDate.getUTCFullYear()}`,
    };
  }

  const daysSinceMonday = (vietnamNow.getUTCDay() + 6) % 7;
  const start = Date.UTC(
    year,
    month,
    vietnamNow.getUTCDate() - daysSinceMonday + offset * 7,
  );
  const lastDay = new Date(start + 6 * DAY_MS);

  return {
    start: toInstant(start),
    end: toInstant(start + 7 * DAY_MS),
    label: `${formatDay(new Date(start))} - ${formatDay(lastDay)}/${lastDay.getUTCFullYear()}`,
  };
};

// A week across two months counts towards the one holding its last day, or
// today while the week is still running.
export const getTargetMonth = (period: BdPeriod, now: Date): BdPeriod =>
  getBdPeriod(
    'month',
    0,
    new Date(Math.min(Date.parse(period.end) - 1, now.getTime())),
  );
