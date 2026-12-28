import { describe, expect, it } from 'vitest';

import { findReplacedReview, inferReviewAppName } from '../review-app-name.util';

const merchant = (name: string, using = true) => ({ app: { id: name, name }, using });

describe('inferReviewAppName', () => {
  it('takes the only app the email can be about', () => {
    expect(inferReviewAppName([merchant('BLOY'), merchant('FRAUD')])).toBe('FRAUD');
  });

  it('prefers the one app still in use', () => {
    expect(inferReviewAppName([merchant('MIDA', false), merchant('EU')])).toBe('EU');
  });

  it('does not guess between two apps or without any', () => {
    expect(inferReviewAppName([merchant('MIDA'), merchant('EU')])).toBeNull();
    expect(inferReviewAppName([merchant('BLOY')])).toBeNull();
    expect(inferReviewAppName([])).toBeNull();
  });
});

describe('findReplacedReview', () => {
  const bloy = { id: '1', appName: 'BLOY' };
  const mida = { id: '2', appName: 'MIDA' };
  const fraud = { id: '3', appName: 'FRAUD' };

  it('takes the latest review of a known app', () => {
    expect(findReplacedReview([bloy, mida, { id: '4', appName: 'MIDA' }], 'MIDA')).toBe(mida);
    expect(findReplacedReview([bloy], 'MIDA')).toBeNull();
  });

  it('takes the only candidate when the app is unknown', () => {
    expect(findReplacedReview([bloy, mida], null)).toBe(mida);
    expect(findReplacedReview([mida, fraud], null)).toBeNull();
  });
});
