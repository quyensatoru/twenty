import { describe, expect, it } from 'vitest';

import { diffChangedFields } from '../diff-changed-fields.util';

describe('diffChangedFields', () => {
  it('returns only the fields whose value changed, old and new side by side', () => {
    expect(
      diffChangedFields(
        { name: 'Chiều', headcount: 1, isActive: true },
        { name: 'Chiều', headcount: 2, isActive: false },
      ),
    ).toEqual({
      oldValue: { headcount: 1, isActive: true },
      newValue: { headcount: 2, isActive: false },
    });
  });

  it('is empty when nothing changed', () => {
    expect(diffChangedFields({ a: 1, b: null }, { a: 1, b: null })).toEqual({
      oldValue: {},
      newValue: {},
    });
  });

  it('compares lists by content', () => {
    expect(
      diffChangedFields({ ids: ['a', 'b'] }, { ids: ['a', 'b'] }).newValue,
    ).toEqual({});
    expect(diffChangedFields({ ids: ['a', 'b'] }, { ids: ['a', 'c'] })).toEqual(
      { oldValue: { ids: ['a', 'b'] }, newValue: { ids: ['a', 'c'] } },
    );
  });

  it('reads a field the before side lacks as changed, with a null old value', () => {
    expect(diffChangedFields({}, { color: '#3b82f6' })).toEqual({
      oldValue: { color: null },
      newValue: { color: '#3b82f6' },
    });
  });

  it('keeps null as a value to write', () => {
    expect(diffChangedFields({ minHours: 2 }, { minHours: null })).toEqual({
      oldValue: { minHours: 2 },
      newValue: { minHours: null },
    });
  });

  it('ignores fields only the before side has', () => {
    expect(diffChangedFields({ id: 'x', a: 1 }, { a: 1 }).newValue).toEqual({});
  });
});
