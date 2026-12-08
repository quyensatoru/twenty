import { describe, expect, it } from 'vitest';

import { SHIFT_SETTING_DEFAULTS } from '../../../../../constants/shift-setting-defaults';
import { type ShiftSettings } from '../../../../../types/shift-settings';
import {
  buildRulesForm,
  isRulesFormChanged,
  readRulesPatch,
} from '../rules-form.util';

const SETTINGS: ShiftSettings = { ...SHIFT_SETTING_DEFAULTS };

describe('buildRulesForm', () => {
  it('turns numbers into text and keeps times and switches', () => {
    expect(buildRulesForm(SETTINGS)).toMatchObject({
      minWeeklyHours: '29',
      registrationDeadlineTime: '23:59',
      autoApproveValidClaims: true,
    });
  });
});

describe('isRulesFormChanged', () => {
  it('is false for the saved values and true after an edit', () => {
    const form = buildRulesForm(SETTINGS);

    expect(isRulesFormChanged(form, SETTINGS)).toBe(false);
    expect(
      isRulesFormChanged({ ...form, lateAfterMinutes: '7' }, SETTINGS),
    ).toBe(true);
    expect(
      isRulesFormChanged({ ...form, notifyManagerOnCancel: false }, SETTINGS),
    ).toBe(true);
  });
});

describe('readRulesPatch', () => {
  it('sends only the rules that changed, as numbers, times and booleans', () => {
    expect(
      readRulesPatch(
        {
          ...buildRulesForm(SETTINGS),
          minWeeklyHours: ' 30 ',
          registrationReminderTime: '19:30',
          requireCrispNoteOnCheckOut: false,
        },
        SETTINGS,
      ),
    ).toEqual({
      ok: true,
      patch: {
        minWeeklyHours: 30,
        registrationReminderTime: '19:30',
        requireCrispNoteOnCheckOut: false,
      },
    });
  });

  it('accepts 0 as a real value', () => {
    expect(
      readRulesPatch(
        { ...buildRulesForm(SETTINGS), lateAfterMinutes: '0' },
        SETTINGS,
      ),
    ).toEqual({ ok: true, patch: { lateAfterMinutes: 0 } });
  });

  it.each(['', '-1', '2.5', 'abc'])('rejects %j as a count', (value) => {
    expect(
      readRulesPatch(
        { ...buildRulesForm(SETTINGS), takeoverMinHours: value },
        SETTINGS,
      ),
    ).toEqual({
      ok: false,
      errors: {
        takeoverMinHours: { message: 'Enter a whole number, 0 or more.' },
      },
    });
  });

  it.each(['8:30', '24:00', '12:60', ''])('rejects %j as a time', (value) => {
    expect(
      readRulesPatch(
        { ...buildRulesForm(SETTINGS), weeklyReportTime: value },
        SETTINGS,
      ),
    ).toEqual({
      ok: false,
      errors: { weeklyReportTime: { message: 'Enter a time as HH:mm.' } },
    });
  });

  it('rejects a weekend maximum below the minimum', () => {
    expect(
      readRulesPatch(
        {
          ...buildRulesForm(SETTINGS),
          weekendShiftsMin: '3',
          weekendShiftsMax: '2',
        },
        SETTINGS,
      ),
    ).toEqual({
      ok: false,
      errors: {
        weekendShiftsMax: {
          message: 'Must be at least the minimum ({minimum}).',
          values: { minimum: 3 },
        },
      },
    });
  });

  it('rejects a very slow threshold at or below the slow one', () => {
    const outcome = readRulesPatch(
      { ...buildRulesForm(SETTINGS), verySlowReplyMinutes: '5' },
      SETTINGS,
    );

    expect(outcome).toEqual({
      ok: false,
      errors: {
        verySlowReplyMinutes: {
          message:
            'Must be above the slow reply threshold ({minutes} minutes).',
          values: { minutes: 5 },
        },
      },
    });
  });

  it('reports every bad field at once', () => {
    const outcome = readRulesPatch(
      {
        ...buildRulesForm(SETTINGS),
        minWeeklyHours: 'x',
        registrationDeadlineTime: 'x',
      },
      SETTINGS,
    );

    expect(outcome.ok).toBe(false);
    expect(Object.keys(outcome.ok ? {} : outcome.errors)).toEqual([
      'minWeeklyHours',
      'registrationDeadlineTime',
    ]);
  });
});
