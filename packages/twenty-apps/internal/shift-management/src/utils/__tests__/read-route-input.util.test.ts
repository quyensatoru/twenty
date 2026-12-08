import { describe, expect, it } from 'vitest';

import {
  pickDefinedKeys,
  readOptionalRecordId,
} from '../read-route-input.util';

describe('pickDefinedKeys', () => {
  it('keeps the listed keys that were sent, null included', () => {
    expect(
      pickDefinedKeys({ a: 1, b: null, c: undefined, d: 4, extra: 'x' }, [
        'a',
        'b',
        'c',
      ]),
    ).toEqual({ a: 1, b: null });
  });

  it('drops keys that are not listed, so a body cannot write other columns', () => {
    expect(pickDefinedKeys({ id: 'row', deletedAt: 'now' }, ['name'])).toEqual(
      {},
    );
  });
});

describe('readOptionalRecordId', () => {
  it('reads a missing id as "create"', () => {
    expect(readOptionalRecordId(undefined)).toEqual({ ok: true, id: null });
    expect(readOptionalRecordId(null)).toEqual({ ok: true, id: null });
  });

  it('reads an id', () => {
    expect(readOptionalRecordId('row-1')).toEqual({ ok: true, id: 'row-1' });
  });

  it.each(['', '  ', 5, {}, []])(
    'rejects %j instead of creating a record',
    (value) => {
      expect(readOptionalRecordId(value).ok).toBe(false);
    },
  );
});
