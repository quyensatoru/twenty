// Monday-first indexes (Mon=0 .. Sun=6) of the days each template kind applies
// to. HOLIDAY_OT is absent on purpose: those slots are offered on holidays
// only, not on a fixed day of every week.
export const WEEK_DAY_INDEXES_BY_DAY_KIND: Readonly<Record<string, number[]>> =
  {
    WEEKDAY: [0, 1, 2, 3, 4],
    WEEKEND: [5, 6],
  };
