import { describe, expect, it } from 'vitest';

import {
  buildTemplateForm,
  readTemplatePayload,
  type TemplateForm,
  toggleMemberId,
} from '../template-form.util';
import { buildTemplate } from './settings-fixtures';

const buildForm = (overrides: Partial<TemplateForm> = {}): TemplateForm => ({
  ...buildTemplateForm(buildTemplate()),
  ...overrides,
});

const expectError = (form: TemplateForm, message: string) => {
  const outcome = readTemplatePayload(form, null);

  expect(outcome.ok).toBe(false);

  if (!outcome.ok) {
    expect(outcome.error.message).toBe(message);
  }
};

describe('buildTemplateForm', () => {
  it('starts a new template as an active required weekday for one CS', () => {
    expect(buildTemplateForm(null)).toEqual({
      name: '',
      code: '',
      startTime: '',
      endTime: '',
      dayKind: 'WEEKDAY',
      headcount: '1',
      isRequired: true,
      isActive: true,
      fixedMemberIds: [],
      allowedMemberIds: [],
      isVariableLength: false,
      minHours: '',
      maxHours: '',
    });
  });

  it('reads a variable-length template', () => {
    expect(
      buildTemplateForm(
        buildTemplate({ isRequired: false, minHours: 2, maxHours: 4 }),
      ),
    ).toMatchObject({
      isRequired: false,
      isVariableLength: true,
      minHours: '2',
      maxHours: '4',
    });
  });

  it('falls back to weekday for an old template with no day kind', () => {
    expect(buildTemplateForm(buildTemplate({ dayKind: null })).dayKind).toBe(
      'WEEKDAY',
    );
  });
});

describe('readTemplatePayload', () => {
  it('builds the payload with the id of the edited template', () => {
    expect(
      readTemplatePayload(
        buildForm({ name: ' Sáng ', headcount: '2', fixedMemberIds: ['a'] }),
        'template-1',
      ),
    ).toEqual({
      ok: true,
      payload: {
        id: 'template-1',
        name: 'Sáng',
        code: 'TC-TT-TR',
        startTime: '09:00',
        endTime: '14:00',
        dayKind: 'WEEKDAY',
        headcount: 2,
        isRequired: true,
        isActive: true,
        fixedMemberIds: ['a'],
        allowedMemberIds: [],
        minHours: null,
        maxHours: null,
      },
    });
  });

  it('drops fixed members from a weekend template', () => {
    const outcome = readTemplatePayload(
      buildForm({ dayKind: 'WEEKEND', fixedMemberIds: ['a'] }),
      null,
    );

    expect(outcome.ok && outcome.payload.fixedMemberIds).toEqual([]);
  });

  it('clears the hour range of a fixed-length template', () => {
    const outcome = readTemplatePayload(
      buildForm({ isVariableLength: false, minHours: '2', maxHours: '4' }),
      null,
    );

    expect(
      outcome.ok && [outcome.payload.minHours, outcome.payload.maxHours],
    ).toEqual([null, null]);
  });

  it('accepts 24:00 as an end and a range up to the template length', () => {
    const outcome = readTemplatePayload(
      buildForm({
        startTime: '19:00',
        endTime: '24:00',
        isVariableLength: true,
        minHours: '2',
        maxHours: '5',
      }),
      null,
    );

    expect(outcome).toMatchObject({
      ok: true,
      payload: { minHours: 2, maxHours: 5 },
    });
  });

  it('rejects the mistakes the route would refuse', () => {
    expectError(buildForm({ name: ' ' }), 'Template name is required.');
    expectError(buildForm({ code: '' }), 'Template code is required.');
    expectError(buildForm({ startTime: '9:00' }), 'Start time must be HH:mm.');
    expectError(
      buildForm({ endTime: '25:00' }),
      'End time must be HH:mm (24:00 allowed).',
    );
    expectError(
      buildForm({ startTime: '00:00', endTime: '24:00' }),
      'Start and end time must differ.',
    );
    expectError(
      buildForm({ headcount: '0' }),
      'Headcount must be a whole number of at least 1.',
    );
    expectError(
      buildForm({ isVariableLength: true, minHours: '', maxHours: '4' }),
      'Minimum and maximum hours must be whole numbers of at least 1.',
    );
    expectError(
      buildForm({ isVariableLength: true, minHours: '4', maxHours: '2' }),
      'Minimum hours cannot exceed maximum hours.',
    );
  });

  it('rejects a maximum longer than the template, with the length', () => {
    expect(
      readTemplatePayload(
        buildForm({ isVariableLength: true, minHours: '2', maxHours: '6' }),
        null,
      ),
    ).toEqual({
      ok: false,
      error: {
        message:
          'Maximum hours cannot be more than the template length ({hours} hours).',
        values: { hours: 5 },
      },
    });
  });
});

describe('toggleMemberId', () => {
  it('adds a missing id and removes a present one', () => {
    expect(toggleMemberId(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleMemberId(['a', 'b'], 'a')).toEqual(['b']);
  });
});
