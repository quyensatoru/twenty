const UTF8_BOM = '﻿';
const MINUTES_PER_HOUR = 60;
// A spreadsheet runs a cell that starts with one of these as a formula.
const FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/;

export const formatDecimalHours = (minutes: number): string =>
  String(Math.round((minutes / MINUTES_PER_HOUR) * 100) / 100);

const escapeCell = (value: string): string => {
  const safeValue = FORMULA_PREFIX_PATTERN.test(value) ? `'${value}` : value;

  return /[",\r\n]/.test(safeValue)
    ? `"${safeValue.replace(/"/g, '""')}"`
    : safeValue;
};

// The one CSV writer of the app: a BOM so Excel reads the UTF-8 right,
// quoting, and the formula guard on every cell.
export const buildCsv = (lines: string[][]): string =>
  `${UTF8_BOM}${lines
    .map((cells) => cells.map(escapeCell).join(','))
    .join('\n')}\n`;
