import { describe, expect, it } from 'vitest';

import {
  buildCsvDataUrl,
  buildCsvDownloadDocument,
  encodeUtf8Base64,
  escapeHtml,
} from '../build-csv-download-document.util';
import { buildCsv } from '../../../utils/build-csv.util';

const decodeUtf8Base64 = (base64: string): string =>
  new TextDecoder('utf-8', { ignoreBOM: true }).decode(
    Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)),
  );

const readDataUrlText = (dataUrl: string): string =>
  decodeUtf8Base64(dataUrl.split(',')[1]);

describe('encodeUtf8Base64', () => {
  it('round-trips Vietnamese text through its UTF-8 bytes', () => {
    const text = 'Hương ND,Chiều 14–19,Quên check-out';

    expect(decodeUtf8Base64(encodeUtf8Base64(text))).toBe(text);
  });
});

describe('buildCsvDataUrl', () => {
  it('starts the file with a UTF-8 byte order mark', () => {
    const dataUrl = buildCsvDataUrl('Ngày,CS\n03/12,Vy VTK');

    expect(dataUrl.startsWith('data:text/csv;charset=utf-8;base64,')).toBe(
      true,
    );
    expect(readDataUrlText(dataUrl)).toBe('﻿Ngày,CS\n03/12,Vy VTK');
  });

  it('keeps a single mark when the route CSV already starts with one', () => {
    const csv = buildCsv([['Ngày', 'CS']]);
    const text = readDataUrlText(buildCsvDataUrl(csv));

    expect(text.startsWith('﻿Ngày')).toBe(true);
    expect(text.startsWith('﻿﻿')).toBe(false);
  });
});

describe('buildCsvDownloadDocument', () => {
  it('escapes the file name and the label, and holds no script', () => {
    const document = buildCsvDownloadDocument({
      csv: 'a,b',
      fileName: 'attendance"<x>.csv',
      label: 'Tải <CSV> & lưu',
      colorScheme: 'dark',
    });

    expect(document).toContain('download="attendance&quot;&lt;x&gt;.csv"');
    expect(document).toContain('>Tải &lt;CSV&gt; &amp; lưu</a>');
    expect(document).toContain('color-scheme: dark');
    expect(document).not.toContain('<script');
  });
});

describe('escapeHtml', () => {
  it('escapes the five HTML-special characters', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
});
