import { describe, expect, it } from 'vitest';

import viCatalog from '../../../locales/vi-VN.json';
import { renderCatalogMessage } from '../render-catalog-message.util';

describe('renderCatalogMessage', () => {
  it('translates a message and fills its placeholders', () => {
    expect(
      renderCatalogMessage(viCatalog, {
        message: 'Too early to check in — opens {opensAt} ICT.',
        values: { opensAt: '13:45' },
      }),
    ).toBe('Chưa tới giờ check-in — mở lúc 13:45.');
  });

  it('translates a message without placeholders', () => {
    expect(
      renderCatalogMessage(viCatalog, { message: 'Already checked in.' }),
    ).toBe('Bạn đã check-in ca này rồi.');
  });

  it('falls back to the English source when the catalog has no entry', () => {
    expect(
      renderCatalogMessage(viCatalog, {
        message: 'Nothing like this in {place}.',
        values: { place: 'the catalog' },
      }),
    ).toBe('Nothing like this in the catalog.');
  });

  it('falls back to the English source for an empty entry', () => {
    expect(
      renderCatalogMessage(
        { 'Not translated yet.': '' },
        {
          message: 'Not translated yet.',
        },
      ),
    ).toBe('Not translated yet.');
  });

  it('keeps a placeholder that has no value', () => {
    expect(
      renderCatalogMessage({}, { message: 'Opens {opensAt}.', values: {} }),
    ).toBe('Opens {opensAt}.');
  });
});
