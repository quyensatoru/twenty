// Excel reads a CSV as ANSI unless it starts with a UTF-8 byte order mark,
// which would garble Vietnamese names.
const UTF8_BOM = '﻿';
const BYTES_PER_CHUNK = 0x8000;

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);

// btoa only takes Latin-1, so the UTF-8 bytes go through it one by one.
export const encodeUtf8Base64 = (value: string): string => {
  const bytes = new TextEncoder().encode(value);
  let binary = '';

  for (let index = 0; index < bytes.length; index += BYTES_PER_CHUNK) {
    binary += String.fromCharCode(
      ...bytes.subarray(index, index + BYTES_PER_CHUNK),
    );
  }

  return btoa(binary);
};

// The export routes already start their CSV with the mark; a second one would
// show up in the first header cell.
export const buildCsvDataUrl = (csv: string): string =>
  `data:text/csv;charset=utf-8;base64,${encodeUtf8Base64(
    csv.startsWith(UTF8_BOM) ? csv : `${UTF8_BOM}${csv}`,
  )}`;

// A front component cannot hand a file to the browser; a script-free frame
// granted only allow-downloads holds a link the user clicks instead.
export const buildCsvDownloadDocument = ({
  csv,
  fileName,
  label,
  colorScheme,
}: {
  csv: string;
  fileName: string;
  label: string;
  colorScheme: 'light' | 'dark';
}): string => {
  const isDark = colorScheme === 'dark';

  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
:root { color-scheme: ${colorScheme}; }
body { margin: 0; color: ${isDark ? '#e6e6e6' : '#333333'}; font: 13px Inter, system-ui, sans-serif; }
a { align-items: center; box-sizing: border-box; display: inline-flex; height: 28px; padding: 0 10px; border: 1px solid #1961ed; border-radius: 4px; color: inherit; font-weight: 500; text-decoration: none; white-space: nowrap; }
a:hover, a:focus-visible { background: ${isDark ? '#ffffff0a' : '#0000000a'}; outline: none; }
</style></head><body>
<a href="${buildCsvDataUrl(csv)}" download="${escapeHtml(fileName)}">${escapeHtml(label)}</a>
</body></html>`;
};
