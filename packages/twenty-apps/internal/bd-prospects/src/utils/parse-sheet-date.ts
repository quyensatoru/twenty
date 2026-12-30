const ISO_DATE_PATTERN = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const DAY_FIRST_DATE_PATTERN = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;

// Day first, as the team writes dates. Null when the day does not exist.
export const parseSheetDate = (text: string): string | null => {
  const isoMatch = ISO_DATE_PATTERN.exec(text.trim());
  const dayFirstMatch = DAY_FIRST_DATE_PATTERN.exec(text.trim());
  const parts =
    isoMatch !== null
      ? [isoMatch[1], isoMatch[2], isoMatch[3]]
      : dayFirstMatch !== null
        ? [dayFirstMatch[3], dayFirstMatch[2], dayFirstMatch[1]]
        : null;

  if (parts === null) {
    return null;
  }

  const [year, month, day] = parts.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
};
