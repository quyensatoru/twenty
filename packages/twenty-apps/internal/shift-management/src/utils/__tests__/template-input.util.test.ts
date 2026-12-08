import { describe, expect, it } from 'vitest';

import { type ShiftTemplateRow } from '../../types/shift-template-row';
import { TEMPLATE_INPUT_KEYS, toTemplateRecord } from '../template-input.util';

const buildRow = (
  overrides: Partial<ShiftTemplateRow> = {},
): ShiftTemplateRow => ({
  id: 'template-1',
  name: 'Chiều',
  code: 'TC-TT-C',
  startTime: '14:00',
  endTime: '19:00',
  dayKind: 'WEEKDAY',
  earlyCheckInMinutes: 15,
  lateCheckOutMinutes: null,
  salaryPerHour: 50000,
  color: '#3b82f6',
  isActive: true,
  headcount: 1,
  isRequired: true,
  fixedMemberIds: null,
  allowedMemberIds: ['member-1'],
  minHours: null,
  maxHours: null,
  ...overrides,
});

describe('toTemplateRecord', () => {
  it('reads null member lists as empty so they compare equal to a saved []', () => {
    const record = toTemplateRecord(buildRow());

    expect(record.fixedMemberIds).toEqual([]);
    expect(record.allowedMemberIds).toEqual(['member-1']);
  });

  it('carries exactly the writable keys and never the legacy pay columns', () => {
    const record = toTemplateRecord(buildRow());

    expect(Object.keys(record).sort()).toEqual([...TEMPLATE_INPUT_KEYS].sort());
    expect(record).not.toHaveProperty('salaryPerHour');
    expect(record).not.toHaveProperty('earlyCheckInMinutes');
    expect(record).not.toHaveProperty('id');
  });
});
