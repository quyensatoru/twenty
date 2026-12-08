import { describe, expect, it } from 'vitest';

import {
  ALL_APPS,
  buildCrispAppFilterValues,
  readAppLabel,
} from '../app-label.util';

describe('readAppLabel', () => {
  it('names the mapped apps', () => {
    expect(readAppLabel('MIDA')).toBe('MIDA Heatmap');
    expect(readAppLabel('FRAUD')).toBe('MIDA Fraud');
    expect(readAppLabel('BLOY')).toBe('BLOY Loyalty');
    expect(readAppLabel('EU')).toBe('MIDA EU Withdrawal');
  });

  it('keeps an unmapped listing name and marks a missing one', () => {
    expect(readAppLabel('Some Other Listing')).toBe('Some Other Listing');
    expect(readAppLabel(null)).toBe('—');
  });
});

describe('buildCrispAppFilterValues', () => {
  it('always offers all apps then MIDA, FRAUD and BLOY in that order', () => {
    expect(buildCrispAppFilterValues([], ALL_APPS)).toEqual([
      ALL_APPS,
      'MIDA',
      'FRAUD',
      'BLOY',
    ]);
  });

  it('adds other apps found in the loaded waits once each, sorted', () => {
    expect(
      buildCrispAppFilterValues(
        ['EU', 'BLOY', null, '', 'EU', 'Another App', 'MIDA'],
        ALL_APPS,
      ),
    ).toEqual([ALL_APPS, 'MIDA', 'FRAUD', 'BLOY', 'Another App', 'EU']);
  });

  it('keeps the selected app when the filtered load no longer lists it', () => {
    expect(buildCrispAppFilterValues([], 'EU')).toEqual([
      ALL_APPS,
      'MIDA',
      'FRAUD',
      'BLOY',
      'EU',
    ]);
  });
});
