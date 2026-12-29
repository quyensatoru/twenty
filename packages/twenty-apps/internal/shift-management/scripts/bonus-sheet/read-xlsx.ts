import { execFileSync } from 'node:child_process';

// Column letter to cell text, one entry per row, by sheet row number.
export type SheetRow = Record<string, string>;
export type SheetTab = Map<number, SheetRow>;

const MAX_ENTRY_BYTES = 256 * 1024 * 1024;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

const decode = (text: string): string =>
  text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const isHex = entity[1]?.toLowerCase() === 'x';

      return String.fromCodePoint(
        parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10),
      );
    }

    return ENTITIES[entity] ?? match;
  });

const readTexts = (xml: string): string =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map(([, text]) => decode(text))
    .join('');

const readAttribute = (tag: string, name: string): string =>
  decode(new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1] ?? '');

// Reads the values a Google Sheet export caches, formulas included.
export const readXlsx = (filePath: string): Map<string, SheetTab> => {
  const readEntry = (entry: string): string =>
    execFileSync('unzip', ['-p', filePath, entry], {
      encoding: 'utf8',
      maxBuffer: MAX_ENTRY_BYTES,
    });
  const sharedStrings = [
    ...readEntry('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g),
  ].map(([, xml]) => readTexts(xml));
  const targetById = new Map(
    [
      ...readEntry('xl/_rels/workbook.xml.rels').matchAll(
        /<Relationship\s([^>]*)>/g,
      ),
    ].map(([, tag]) => [
      readAttribute(tag, 'Id'),
      readAttribute(tag, 'Target').replace(/^\/?(xl\/)?/, 'xl/'),
    ]),
  );

  const readTab = (entry: string): SheetTab => {
    const tab: SheetTab = new Map();

    for (const [, tag, body, value] of readEntry(entry).matchAll(
      /<c\s([^>]*?)(?:\/>|>((?:<f[\s\S]*?(?:<\/f>|\/>))?(?:<v>([\s\S]*?)<\/v>)?[\s\S]*?)<\/c>)/g,
    )) {
      const [, column, row] =
        /^([A-Z]+)(\d+)$/.exec(readAttribute(tag, 'r')) ?? [];
      const type = readAttribute(tag, 't');
      const text =
        type === 's'
          ? (sharedStrings[Number(value)] ?? '')
          : type === 'inlineStr'
            ? readTexts(body ?? '')
            : decode(value ?? '');

      if (column !== undefined && text !== '') {
        tab.set(Number(row), { ...tab.get(Number(row)), [column]: text });
      }
    }

    return tab;
  };

  return new Map(
    [...readEntry('xl/workbook.xml').matchAll(/<sheet\s([^>]*)>/g)].map(
      ([, tag]) => [
        readAttribute(tag, 'name'),
        readTab(targetById.get(readAttribute(tag, 'r:id')) ?? ''),
      ],
    ),
  );
};
