import { describe, expect, it } from 'vitest';

import { isValidCommandToken } from '../is-valid-command-token.util';

describe('isValidCommandToken', () => {
  it('accepts the configured token', () => {
    expect(isValidCommandToken('s3cret-token', 's3cret-token')).toBe(true);
  });

  it.each([
    ['a different token', 'other-token'],
    ['a longer token', 's3cret-token-and-more'],
    ['a shorter token', 's3cret'],
    ['an empty token', ''],
    ['a number', 42],
    ['no token', undefined],
    ['null', null],
  ])('refuses %s', (_label, providedToken) => {
    expect(isValidCommandToken(providedToken, 's3cret-token')).toBe(false);
  });

  it('refuses every token while none is configured', () => {
    expect(isValidCommandToken('', '')).toBe(false);
    expect(isValidCommandToken('anything', '')).toBe(false);
  });
});
