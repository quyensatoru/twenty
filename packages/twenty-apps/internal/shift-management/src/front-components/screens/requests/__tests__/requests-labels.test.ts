import { describe, expect, it } from 'vitest';

import { readManagerWarningText, readWindowText } from '../requests-labels';

describe('readManagerWarningText', () => {
  it('words the leave hours warning about the requester, by name', () => {
    expect(
      readManagerWarningText(
        {
          message: 'Your week drops to {hours}h, under the {minimum}h minimum.',
          values: { hours: 15, minimum: 23 },
        },
        'Jane Doe',
      ),
    ).toBe('The week of Jane Doe drops to 15h, under the 23h minimum.');
  });

  it('keeps any other warning as the server wrote it', () => {
    expect(
      readManagerWarningText(
        { message: 'Something else.', values: {} },
        'Jane',
      ),
    ).toBe('Something else.');
  });
});

describe('readWindowText', () => {
  it('writes the hours of a window as hours and minutes, not as a decimal', () => {
    expect(readWindowText('09:00', '10:30', 90)).toBe('09:00–10:30 (1h30)');
    expect(readWindowText('04:00', '05:50', 110)).toBe('04:00–05:50 (1h50)');
  });

  it('keeps whole hours short', () => {
    expect(readWindowText('19:00', '24:00', 300)).toBe('19:00–24:00 (5h)');
  });
});
