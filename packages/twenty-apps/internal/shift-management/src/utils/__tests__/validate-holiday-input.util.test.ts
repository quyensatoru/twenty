import { describe, expect, it } from 'vitest';

import { validateHolidayInput } from '../validate-holiday-input.util';

const buildCandidate = (
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  name: 'Quốc khánh',
  date: '2026-09-02',
  multiplier: 2,
  ...overrides,
});

const expectError = (
  candidate: Record<string, unknown>,
  expectedError: RegExp,
) => {
  const outcome = validateHolidayInput(candidate);

  expect(outcome.ok).toBe(false);

  if (!outcome.ok) {
    expect(outcome.error).toMatch(expectedError);
  }
};

describe('validateHolidayInput', () => {
  it('accepts a holiday and defaults it to active', () => {
    expect(validateHolidayInput(buildCandidate())).toEqual({
      ok: true,
      data: {
        name: 'Quốc khánh',
        date: '2026-09-02',
        multiplier: 2,
        isActive: true,
      },
    });
  });

  it.each([1.5, 2])('accepts a multiplier of %s', (multiplier) => {
    expect(validateHolidayInput(buildCandidate({ multiplier })).ok).toBe(true);
  });

  it.each([1, 1.75, 3, 0, '2', null])(
    'rejects %s as a multiplier',
    (multiplier) => {
      expectError(
        buildCandidate({ multiplier }),
        /multiplier must be 1\.5 or 2/i,
      );
    },
  );

  it.each(['2026-9-2', '02/09/2026', '2026-02-30', '2026-13-01', '', null])(
    'rejects %s as a date',
    (date) => {
      expectError(buildCandidate({ date }), /date must be a real day/i);
    },
  );

  it('accepts a leap day only in a leap year', () => {
    expect(
      validateHolidayInput(buildCandidate({ date: '2028-02-29' })).ok,
    ).toBe(true);
    expectError(
      buildCandidate({ date: '2027-02-29' }),
      /date must be a real day/i,
    );
  });

  it('requires a name and trims it', () => {
    expectError(buildCandidate({ name: '   ' }), /name is required/i);

    const outcome = validateHolidayInput(buildCandidate({ name: ' Tết ' }));

    expect(outcome.ok && outcome.data.name).toBe('Tết');
  });

  it('rejects an isActive that is not a boolean', () => {
    expectError(
      buildCandidate({ isActive: 'no' }),
      /active must be true or false/i,
    );
  });
});
