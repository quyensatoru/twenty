import { describe, expect, it } from 'vitest';

import { parseMarkReadInput } from '../parse-mark-read-input.util';

describe('parseMarkReadInput', () => {
  it('accepts a list of ids', () => {
    expect(parseMarkReadInput({ ids: ['a', 'b'] })).toEqual({
      ok: true,
      ids: ['a', 'b'],
      all: false,
    });
  });

  it('accepts all, ignoring any ids sent with it', () => {
    expect(parseMarkReadInput({ all: true, ids: ['a'] })).toEqual({
      ok: true,
      ids: [],
      all: true,
    });
  });

  it.each([
    ['no body', null],
    ['an empty body', {}],
    ['all false and no ids', { all: false }],
    ['an empty id list', { ids: [] }],
    ['ids that are not an array', { ids: 'a' }],
    ['an id that is not a string', { ids: ['a', 3] }],
    ['an empty id', { ids: [''] }],
  ])('rejects %s', (_label, body) => {
    expect(parseMarkReadInput(body)).toEqual({
      ok: false,
      error: expect.stringContaining('ids'),
    });
  });
});
