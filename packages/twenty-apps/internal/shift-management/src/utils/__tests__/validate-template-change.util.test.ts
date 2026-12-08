import { describe, expect, it } from 'vitest';

import {
  validateTemplateDelete,
  validateTemplateInput,
} from '../validate-template-change.util';

const buildCandidate = (
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  name: 'Chiều',
  code: 'TC-TT-C',
  startTime: '14:00',
  endTime: '19:00',
  dayKind: 'WEEKDAY',
  ...overrides,
});

const expectError = (
  candidate: Record<string, unknown>,
  expectedError: string | RegExp,
) => {
  const outcome = validateTemplateInput(candidate);

  expect(outcome.ok).toBe(false);

  if (!outcome.ok) {
    expect(outcome.error).toMatch(expectedError);
  }
};

const expectLengthError = (
  candidate: Record<string, unknown>,
  hours: number,
) => {
  expect(validateTemplateInput(candidate)).toEqual({
    ok: false,
    error:
      'Maximum hours cannot be more than the template length ({hours} hours).',
    values: { hours },
  });
};

describe('validateTemplateDelete', () => {
  it('allows deleting a template no future shift uses', () => {
    expect(validateTemplateDelete({ futureActiveShiftCount: 0 })).toEqual({
      ok: true,
    });
  });

  it('refuses a template that future active shifts still use (edge 5)', () => {
    expect(validateTemplateDelete({ futureActiveShiftCount: 3 })).toEqual({
      ok: false,
      error: 'Cannot delete: {count} shifts still use this template.',
    });
  });
});

describe('validateTemplateInput', () => {
  it('accepts a minimal template and fills the defaults', () => {
    expect(validateTemplateInput(buildCandidate())).toEqual({
      ok: true,
      data: {
        name: 'Chiều',
        code: 'TC-TT-C',
        startTime: '14:00',
        endTime: '19:00',
        dayKind: 'WEEKDAY',
        headcount: 1,
        isRequired: true,
        isActive: true,
        fixedMemberIds: [],
        allowedMemberIds: [],
        minHours: null,
        maxHours: null,
      },
    });
  });

  it('trims the name and the code', () => {
    const outcome = validateTemplateInput(
      buildCandidate({ name: '  Chiều ', code: ' TC-TT-C ' }),
    );

    expect(outcome.ok && outcome.data.name).toBe('Chiều');
    expect(outcome.ok && outcome.data.code).toBe('TC-TT-C');
  });

  it('accepts the variable-length extra night template (2 to 4 hours of 5)', () => {
    const outcome = validateTemplateInput(
      buildCandidate({
        name: 'Đêm (thêm)',
        code: 'TC-TT-D',
        startTime: '00:00',
        endTime: '05:00',
        isRequired: false,
        minHours: 2,
        maxHours: 4,
      }),
    );

    expect(outcome.ok).toBe(true);
  });

  it('accepts a maximum equal to the template length', () => {
    expect(
      validateTemplateInput(buildCandidate({ minHours: 2, maxHours: 5 })).ok,
    ).toBe(true);
  });

  it('accepts a template that ends at 24:00', () => {
    expect(
      validateTemplateInput(
        buildCandidate({ startTime: '19:00', endTime: '24:00' }),
      ).ok,
    ).toBe(true);
  });

  it('rejects minHours above maxHours', () => {
    expectError(
      buildCandidate({ minHours: 4, maxHours: 2 }),
      /minimum hours cannot exceed maximum hours/i,
    );
  });

  it('rejects maxHours above the template length', () => {
    expectLengthError(buildCandidate({ minHours: 2, maxHours: 6 }), 5);
  });

  it('measures an overnight template across midnight', () => {
    expect(
      validateTemplateInput(
        buildCandidate({
          startTime: '22:00',
          endTime: '02:00',
          minHours: 1,
          maxHours: 4,
        }),
      ).ok,
    ).toBe(true);
    expectLengthError(
      buildCandidate({
        startTime: '22:00',
        endTime: '02:00',
        minHours: 1,
        maxHours: 5,
      }),
      4,
    );
  });

  it('does not round a partial hour up to a whole one', () => {
    expectLengthError(
      buildCandidate({
        startTime: '05:30',
        endTime: '09:00',
        minHours: 1,
        maxHours: 4,
      }),
      3.5,
    );
  });

  it('requires minHours and maxHours together', () => {
    expectError(
      buildCandidate({ minHours: 2 }),
      /both minimum and maximum hours/i,
    );
    expectError(
      buildCandidate({ maxHours: 4 }),
      /both minimum and maximum hours/i,
    );
  });

  it.each([0, 1.5, -1, '2'])('rejects %s as an hour bound', (hours) => {
    expectError(
      buildCandidate({ minHours: hours, maxHours: 4 }),
      /whole numbers of at least 1/i,
    );
  });

  it('rejects fixed members on a template that is not a weekday one', () => {
    expectError(
      buildCandidate({ dayKind: 'WEEKEND', fixedMemberIds: ['member-1'] }),
      /fixed members apply to weekday templates only/i,
    );
  });

  it('accepts fixed members on a weekday template and an allowed list on any kind', () => {
    const outcome = validateTemplateInput(
      buildCandidate({
        fixedMemberIds: ['member-1'],
        allowedMemberIds: ['member-1', 'member-2'],
      }),
    );

    expect(outcome.ok && outcome.data.fixedMemberIds).toEqual(['member-1']);
    expect(outcome.ok && outcome.data.allowedMemberIds).toEqual([
      'member-1',
      'member-2',
    ]);
  });

  it('reads null member lists as empty', () => {
    const outcome = validateTemplateInput(
      buildCandidate({ fixedMemberIds: null, allowedMemberIds: null }),
    );

    expect(outcome.ok && outcome.data.fixedMemberIds).toEqual([]);
    expect(outcome.ok && outcome.data.allowedMemberIds).toEqual([]);
  });

  it('keeps a free-form color from an old template and omits it when not sent', () => {
    const withColor = validateTemplateInput(buildCandidate({ color: 'blue' }));
    const withoutColor = validateTemplateInput(buildCandidate());

    expect(withColor.ok && withColor.data.color).toBe('blue');
    expect(withoutColor.ok && 'color' in withoutColor.data).toBe(false);
    expectError(buildCandidate({ color: 5 }), /color must be text/i);
  });

  it('rejects member lists that are not arrays of ids', () => {
    expectError(
      buildCandidate({ allowedMemberIds: 'member-1' }),
      /arrays of member ids/i,
    );
    expectError(
      buildCandidate({ fixedMemberIds: [1] }),
      /arrays of member ids/i,
    );
  });

  it.each([
    [{ name: '  ' }, /name is required/i],
    [{ code: '' }, /code is required/i],
    [{ startTime: '9:00' }, /start time must be HH:mm/i],
    [{ startTime: '24:00' }, /start time must be HH:mm/i],
    [{ endTime: '25:00' }, /end time must be HH:mm/i],
    [{ endTime: '14:00' }, /start and end time must differ/i],
    [{ dayKind: 'HOLIDAY' }, /day kind must be/i],
    [{ headcount: 0 }, /headcount must be a whole number of at least 1/i],
    [{ headcount: 1.5 }, /headcount must be a whole number of at least 1/i],
    [{ isRequired: 'yes' }, /required must be true or false/i],
    [{ isActive: 1 }, /active must be true or false/i],
  ])('rejects %j', (overrides, expectedError) => {
    expectError(buildCandidate(overrides), expectedError);
  });
});
