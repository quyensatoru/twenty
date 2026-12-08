import { describe, expect, it } from 'vitest';

import { formatDuration } from '../format-duration.util';

describe('formatDuration', () => {
  it.each([
    [300, '5h'],
    [20, '0h20'],
    [288, '4h48'],
    [10, '0h10'],
    [0, '0h'],
    [65.4, '1h05'],
  ])('writes %d minutes as %s', (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });
});
