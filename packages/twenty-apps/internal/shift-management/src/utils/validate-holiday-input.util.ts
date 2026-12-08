const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ALLOWED_MULTIPLIERS: readonly number[] = [1.5, 2];

export type HolidayWriteData = {
  name: string;
  date: string;
  multiplier: number;
  isActive: boolean;
};

export type HolidayValidation =
  | { ok: true; data: HolidayWriteData }
  | { ok: false; error: string };

// A day that rolls over when built (2026-02-30 becomes March) is not a day.
const isRealDate = (value: unknown): value is string => {
  const parts = typeof value === 'string' ? DATE_PATTERN.exec(value) : null;

  if (parts === null) {
    return false;
  }

  const [year, month, day] = parts.slice(1).map(Number);
  const built = new Date(Date.UTC(year, month - 1, day));

  return (
    built.getUTCFullYear() === year &&
    built.getUTCMonth() === month - 1 &&
    built.getUTCDate() === day
  );
};

// A complete candidate; the route merges a partial update over the stored row
// first.
export const validateHolidayInput = (
  candidate: Record<string, unknown>,
): HolidayValidation => {
  const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';

  if (name.length === 0) {
    return { ok: false, error: 'Holiday name is required.' };
  }

  if (!isRealDate(candidate.date)) {
    return { ok: false, error: 'Date must be a real day, as YYYY-MM-DD.' };
  }

  const { multiplier } = candidate;

  if (
    typeof multiplier !== 'number' ||
    !ALLOWED_MULTIPLIERS.includes(multiplier)
  ) {
    return { ok: false, error: 'Multiplier must be 1.5 or 2.' };
  }

  const isActive = candidate.isActive ?? true;

  if (typeof isActive !== 'boolean') {
    return { ok: false, error: 'Active must be true or false.' };
  }

  return {
    ok: true,
    data: { name, date: candidate.date, multiplier, isActive },
  };
};
