import { t } from 'twenty-sdk/front-component';

import {
  MERCHANT_PLAN_ALIASES,
  SHOPIFY_PLAN_OPTIONS,
} from '../constants/shopify-plans';

import { toAppKey } from './app-key';
import { isPlausibleEmail } from './is-plausible-email';
import { normalizeDomain } from './normalize-domain';
import { parseDelimitedText } from './parse-delimited-text';

export const PROSPECT_CSV_COLUMNS = [
  'domain',
  'shopName',
  'email',
  'shopifyPlan',
  'app',
  'industry',
] as const;

const REQUIRED_COLUMNS = ['domain', 'app'] as const;

const MAX_ROWS = 5000;
const MAX_FILE_LENGTH = 5_000_000;

// Both vocabularies are accepted: a PO exporting from BLOY pastes UNLIMITED or
// SHOPIFY_PLUS, one exporting from MIDA pastes ADVANCED or PLUS.
const PLAN_BY_ACCEPTED_SPELLING: Record<string, string> = {
  ...MERCHANT_PLAN_ALIASES,
  ...Object.fromEntries(
    SHOPIFY_PLAN_OPTIONS.map((option) => [
      option.value as string,
      option.value as string,
    ]),
  ),
};

const ACCEPTED_PLAN_SPELLINGS = Object.keys(PLAN_BY_ACCEPTED_SPELLING).sort();

export type ParsedProspectRow = {
  lineNumber: number;
  domain: string;
  shopName: string | null;
  email: string | null;
  shopifyPlan: string | null;
  appKey: string;
  industry: string | null;
};

export type ProspectCsvRowError = {
  lineNumber: number;
  message: string;
};

export type ParsedProspectCsv = {
  rows: ParsedProspectRow[];
  errors: ProspectCsvRowError[];
  ignoredColumns: string[];
};

export const parseProspectCsv = (fileContent: string): ParsedProspectCsv => {
  if (fileContent.length > MAX_FILE_LENGTH) {
    return {
      rows: [],
      errors: [{ lineNumber: 0, message: t('File is too large (max 5 MB)') }],
      ignoredColumns: [],
    };
  }

  const records = parseDelimitedText(fileContent);

  if (records.length === 0) {
    return {
      rows: [],
      errors: [{ lineNumber: 0, message: t('File is empty') }],
      ignoredColumns: [],
    };
  }

  const header = records[0].map((cell) => cell.trim());
  const columnIndexByName = new Map<string, number>();

  header.forEach((columnName, index) => {
    const match = PROSPECT_CSV_COLUMNS.find(
      (known) => known.toLowerCase() === columnName.toLowerCase(),
    );

    if (match !== undefined && !columnIndexByName.has(match)) {
      columnIndexByName.set(match, index);
    }
  });

  const missingColumns = REQUIRED_COLUMNS.filter(
    (column) => !columnIndexByName.has(column),
  );

  if (missingColumns.length > 0) {
    return {
      rows: [],
      errors: [
        {
          lineNumber: 1,
          message: t('Missing required column(s): {columns}', {
            columns: missingColumns.join(', '),
          }),
        },
      ],
      ignoredColumns: [],
    };
  }

  const ignoredColumns = header.filter(
    (columnName) =>
      columnName !== '' &&
      !PROSPECT_CSV_COLUMNS.some(
        (known) => known.toLowerCase() === columnName.toLowerCase(),
      ),
  );

  const dataRecords = records.slice(1);
  const rows: ParsedProspectRow[] = [];
  const errors: ProspectCsvRowError[] = [];

  if (dataRecords.length > MAX_ROWS) {
    return {
      rows: [],
      errors: [
        {
          lineNumber: 0,
          message: t('Too many rows: {count} (max {max})', {
            count: dataRecords.length,
            max: MAX_ROWS,
          }),
        },
      ],
      ignoredColumns,
    };
  }

  dataRecords.forEach((record, index) => {
    const lineNumber = index + 2;
    const cellAt = (column: (typeof PROSPECT_CSV_COLUMNS)[number]): string => {
      const columnIndex = columnIndexByName.get(column);

      return columnIndex === undefined
        ? ''
        : (record[columnIndex] ?? '').trim();
    };

    if (record.every((cell) => cell.trim() === '')) {
      return;
    }

    const domain = normalizeDomain(cellAt('domain'));

    if (domain === null) {
      errors.push({
        lineNumber,
        message: t('Invalid or missing domain: "{domain}"', {
          domain: cellAt('domain'),
        }),
      });

      return;
    }

    const appKey = toAppKey(cellAt('app'));

    if (appKey === null) {
      errors.push({ lineNumber, message: t('Missing app name') });

      return;
    }

    const rawPlan = cellAt('shopifyPlan');
    const spelling = rawPlan === '' ? null : rawPlan.trim().toUpperCase();
    const shopifyPlan =
      spelling === null ? null : (PLAN_BY_ACCEPTED_SPELLING[spelling] ?? null);

    if (spelling !== null && shopifyPlan === null) {
      errors.push({
        lineNumber,
        message: t('Unknown Shopify plan "{plan}" (expected one of {plans})', {
          plan: rawPlan,
          plans: ACCEPTED_PLAN_SPELLINGS.join(', '),
        }),
      });

      return;
    }

    const rawEmail = cellAt('email');

    if (rawEmail !== '' && !isPlausibleEmail(rawEmail)) {
      errors.push({
        lineNumber,
        message: t('Invalid email: "{email}"', { email: rawEmail }),
      });

      return;
    }

    const shopName = cellAt('shopName');
    const industry = cellAt('industry');

    rows.push({
      lineNumber,
      domain,
      shopName: shopName === '' ? null : shopName,
      email: rawEmail === '' ? null : rawEmail.toLowerCase(),
      shopifyPlan,
      appKey,
      industry: industry === '' ? null : industry,
    });
  });

  return { rows, errors, ignoredColumns };
};
