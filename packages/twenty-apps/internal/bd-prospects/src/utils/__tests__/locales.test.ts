import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

type Catalog = Record<string, string | Record<string, string>>;

const readCatalog = (locale: string): Catalog =>
  JSON.parse(
    readFileSync(
      path.join(__dirname, '../../../locales', `${locale}.json`),
      'utf8',
    ),
  );
const flatten = (catalog: Catalog) =>
  Object.entries(catalog).flatMap(([key, value]) =>
    typeof value === 'string' ? [[key, value]] : Object.entries(value),
  );
const getPlaceholders = (message: string) =>
  (message.match(/\{\w+\}/g) ?? []).sort();

describe('Vietnamese catalog', () => {
  const entries = flatten(readCatalog('vi-VN'));

  it('covers every English message', () => {
    expect(entries.map(([key]) => key)).toEqual(
      flatten(readCatalog('en')).map(([key]) => key),
    );
    expect(entries.filter(([, value]) => value === '')).toEqual([]);
  });

  it('keeps the placeholders', () => {
    expect(
      entries.filter(
        ([key, value]) =>
          getPlaceholders(key).join() !== getPlaceholders(value).join(),
      ),
    ).toEqual([]);
  });
});
