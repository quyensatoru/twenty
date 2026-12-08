import { describe, expect, it } from 'vitest';

import { SHIFT_SETTING_DEFAULTS } from '../../constants/shift-setting-defaults';
import { validateSettingsInput } from '../validate-settings-input.util';

const expectError = (
  input: unknown,
  expectedError: string | RegExp,
  expectedValues?: { key: string },
) => {
  const outcome = validateSettingsInput(input);

  expect(outcome.ok).toBe(false);

  if (!outcome.ok) {
    expect(outcome.error).toMatch(expectedError);

    if (expectedValues !== undefined) {
      expect(outcome.values).toEqual(expectedValues);
    }
  }
};

describe('validateSettingsInput', () => {
  it('accepts valid values and keeps only the keys that were sent', () => {
    expect(
      validateSettingsInput({
        minWeeklyHours: 30,
        registrationDeadlineTime: '22:30',
        autoApproveValidClaims: false,
      }),
    ).toEqual({
      ok: true,
      data: {
        minWeeklyHours: 30,
        registrationDeadlineTime: '22:30',
        autoApproveValidClaims: false,
      },
    });
  });

  it('accepts an empty object as "change nothing"', () => {
    expect(validateSettingsInput({})).toEqual({ ok: true, data: {} });
  });

  it('skips a key sent as undefined', () => {
    expect(validateSettingsInput({ lateAfterMinutes: undefined })).toEqual({
      ok: true,
      data: {},
    });
  });

  it('accepts zero as a count', () => {
    expect(validateSettingsInput({ lateAfterMinutes: 0 })).toEqual({
      ok: true,
      data: { lateAfterMinutes: 0 },
    });
  });

  it('reads whole numbers sent as digit strings from a text input', () => {
    expect(validateSettingsInput({ lateAfterMinutes: ' 7 ' })).toEqual({
      ok: true,
      data: { lateAfterMinutes: 7 },
    });
  });

  it('stores null for an empty value so the default applies', () => {
    expect(
      validateSettingsInput({
        minWeeklyHours: null,
        weeklyReportTime: '',
        autoApproveValidClaims: '  ',
      }),
    ).toEqual({
      ok: true,
      data: {
        minWeeklyHours: null,
        weeklyReportTime: null,
        autoApproveValidClaims: null,
      },
    });
  });

  it.each([
    'registrationDeadlineTime',
    'registrationReminderTime',
    'weeklyReportTime',
  ] as const)('requires %s to be an HH:mm clock time', (key) => {
    expect(validateSettingsInput({ [key]: '08:30' }).ok).toBe(true);
    expect(validateSettingsInput({ [key]: '23:59' }).ok).toBe(true);
    expectError({ [key]: '8:30' }, '{key} must be HH:mm.', { key });
    expectError({ [key]: '24:00' }, '{key} must be HH:mm.', { key });
    expectError({ [key]: '12:60' }, '{key} must be HH:mm.', { key });
    expectError({ [key]: 830 }, '{key} must be HH:mm.', { key });
  });

  it.each([-1, 1.5, 'abc', '1.5', '-3', Number.NaN, true])(
    'rejects %s as a minute or hour count',
    (value) => {
      expectError(
        { lateCancelHours: value },
        '{key} must be a non-negative whole number.',
        { key: 'lateCancelHours' },
      );
    },
  );

  it('rejects a non-boolean on a switch', () => {
    expectError(
      { notifyManagerOnCancel: 'yes' },
      '{key} must be true or false.',
      {
        key: 'notifyManagerOnCancel',
      },
    );
  });

  it('rejects a key the rules do not have, including the sync cursors', () => {
    expectError({ unknownRule: 1 }, 'Unknown setting: {key}.', {
      key: 'unknownRule',
    });
    expectError({ crispCursorAt: '2026-12-07T00:00:00Z' }, /Unknown setting/, {
      key: 'crispCursorAt',
    });
    expectError({ constructor: 1 }, 'Unknown setting: {key}.', {
      key: 'constructor',
    });
  });

  it('rejects input that is not an object', () => {
    expectError(null, /settings must be an object/i);
    expectError([], /settings must be an object/i);
    expectError('minWeeklyHours', /settings must be an object/i);
  });

  it('knows every default key and gives each the type its default has', () => {
    for (const [key, defaultValue] of Object.entries(SHIFT_SETTING_DEFAULTS)) {
      const outcome = validateSettingsInput({ [key]: defaultValue });

      expect(outcome).toEqual({ ok: true, data: { [key]: defaultValue } });
    }
  });
});
