import { describe, expect, it } from 'vitest';

import { parseSheetDate } from '../parse-sheet-date';

describe('parseSheetDate', () => {
  it.each([
    ['2027-01-05', '2027-01-05'],
    ['5/1/2027', '2027-01-05'],
    ['05-01-2027', '2027-01-05'],
  ])('reads %s as %s', (text, expected) => {
    expect(parseSheetDate(text)).toBe(expected);
  });

  it.each(['31/02/2027', '1/13/2027', 'next week', ''])(
    'refuses "%s"',
    (text) => {
      expect(parseSheetDate(text)).toBeNull();
    },
  );
});
