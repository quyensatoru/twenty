import { t } from 'twenty-sdk/front-component';

import {
  PARTNER_STATUS_OPTIONS,
  PARTNER_TYPE_OPTIONS,
  type PartnerStatus,
  type PartnerType,
} from '../constants/partner-options';
import { isPlausibleEmail } from './is-plausible-email';
import { normalizeDomain } from './normalize-domain';
import { parseDelimitedText } from './parse-delimited-text';
import { type ProspectCsvRowError } from './parse-prospect-csv';
import { parseSheetDate } from './parse-sheet-date';

const MAX_ROWS = 5000;
const MAX_TEXT_LENGTH = 5_000_000;

// Headers are matched without case, spaces or punctuation, so a sheet pasted
// as it is needs no renaming.
const HEADER_ALIASES = {
  company: [
    'company',
    'companyname',
    'partner',
    'partnername',
    'name',
    'têncôngty',
    'côngty',
  ],
  website: ['website', 'domain', 'url'],
  contact: ['contact', 'contactname', 'contactperson', 'ngườiliênhệ'],
  jobTitle: ['jobtitle', 'title', 'position', 'role', 'chứcdanh'],
  email: ['email', 'emailaddress', 'contactemail'],
  linkedin: ['linkedin', 'linkedinurl', 'linkedinprofile'],
  type: ['type', 'partnertype', 'loạipartner'],
  status: ['status', 'trạngthái'],
  nextFollowUp: [
    'nextfollowup',
    'followup',
    'followupdate',
    'nextfollowupdate',
    'ngàyfollowup',
  ],
  registered: [
    'registered',
    'joinedtheprogram',
    'joinedprogram',
    'signedup',
    'đãđăngkýchươngtrình',
    'đãđăngký',
  ],
} as const;

export type PartnerCsvColumn = keyof typeof HEADER_ALIASES;

export const PARTNER_CSV_COLUMNS = Object.keys(
  HEADER_ALIASES,
) as PartnerCsvColumn[];

const STATUS_ALIASES: Record<string, PartnerStatus> = {
  new: 'NOT_CONTACTED',
  demo: 'MEETING',
  negotiation: 'PROPOSAL',
  converted: 'WON',
  rejected: 'NOT_INTERESTED',
  softnohẹnsau: 'SOFT_NO',
};

const TYPE_ALIASES: Record<string, PartnerType> = {
  tech: 'TECH_PARTNER',
  technology: 'TECH_PARTNER',
  technologypartner: 'TECH_PARTNER',
};

const YES_VALUES = ['yes', 'y', 'true', '1', 'x', 'có', 'rồi'];
const NO_VALUES = ['no', 'n', 'false', '0', '', 'không', 'chưa'];

export type ParsedPartnerRow = {
  lineNumber: number;
  company: string;
  website: string | null;
  contact: string | null;
  jobTitle: string | null;
  email: string | null;
  linkedin: string | null;
  type: PartnerType | null;
  status: PartnerStatus | null;
  nextFollowUp: string | null;
  isRegistered: boolean;
};

export type ParsedPartnerCsv = {
  rows: ParsedPartnerRow[];
  errors: ProspectCsvRowError[];
  ignoredColumns: string[];
};

const toLookupKey = (value: string): string =>
  value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

const findOptionValue = <TValue extends string>(
  options: readonly { value: TValue; label: string }[],
  aliases: Record<string, TValue>,
  text: string,
): TValue | undefined => {
  const key = toLookupKey(text);

  return (
    options.find(
      (option) =>
        toLookupKey(option.label) === key || toLookupKey(option.value) === key,
    )?.value ?? aliases[key]
  );
};

const toWebUrl = (value: string): string =>
  value.includes('://') ? value : `https://${value}`;

const refuse = (lineNumber: number, message: string): ParsedPartnerCsv => ({
  rows: [],
  errors: [{ lineNumber, message }],
  ignoredColumns: [],
});

export const parsePartnerCsv = (text: string): ParsedPartnerCsv => {
  if (text.length > MAX_TEXT_LENGTH) {
    return refuse(0, t('File is too large (max 5 MB)'));
  }

  // Cells copied from Google Sheets or Excel arrive separated by tabs.
  const delimiter = text.split('\n', 1)[0].includes('\t') ? '\t' : ',';
  const records = parseDelimitedText(text, delimiter);

  if (records.length === 0) {
    return refuse(0, t('File is empty'));
  }

  const columnIndexByName = new Map<PartnerCsvColumn, number>();
  const ignoredColumns: string[] = [];

  records[0].forEach((header, index) => {
    const key = toLookupKey(header);
    const column = PARTNER_CSV_COLUMNS.find((candidate) =>
      (HEADER_ALIASES[candidate] as readonly string[]).includes(key),
    );

    if (column !== undefined && !columnIndexByName.has(column)) {
      columnIndexByName.set(column, index);
    } else if (header.trim() !== '') {
      ignoredColumns.push(header.trim());
    }
  });

  if (!columnIndexByName.has('company')) {
    return refuse(1, t('Missing required column: company'));
  }

  if (!columnIndexByName.has('email') && !columnIndexByName.has('website')) {
    return refuse(1, t('Add an email or a website column'));
  }

  const dataRecords = records.slice(1);

  if (dataRecords.length > MAX_ROWS) {
    return refuse(
      0,
      t('Too many rows: {count} (max {max})', {
        count: dataRecords.length,
        max: MAX_ROWS,
      }),
    );
  }

  const rows: ParsedPartnerRow[] = [];
  const errors: ProspectCsvRowError[] = [];

  dataRecords.forEach((record, index) => {
    if (record.every((cell) => cell.trim() === '')) {
      return;
    }

    const lineNumber = index + 2;
    const cellAt = (column: PartnerCsvColumn): string => {
      const columnIndex = columnIndexByName.get(column);

      return columnIndex === undefined
        ? ''
        : (record[columnIndex] ?? '').trim();
    };
    const textAt = (column: PartnerCsvColumn): string | null =>
      cellAt(column) === '' ? null : cellAt(column);

    const company = cellAt('company');
    const email = textAt('email')?.toLowerCase() ?? null;
    const rawWebsite = textAt('website');
    const website = rawWebsite === null ? null : normalizeDomain(rawWebsite);
    const rawType = textAt('type');
    const type =
      rawType === null
        ? null
        : findOptionValue(PARTNER_TYPE_OPTIONS, TYPE_ALIASES, rawType);
    const rawStatus = textAt('status');
    const status =
      rawStatus === null
        ? null
        : findOptionValue(PARTNER_STATUS_OPTIONS, STATUS_ALIASES, rawStatus);
    const rawFollowUp = textAt('nextFollowUp');
    const nextFollowUp =
      rawFollowUp === null ? null : parseSheetDate(rawFollowUp);
    const registered = cellAt('registered').toLowerCase();
    const isRegistered = YES_VALUES.includes(registered);
    const linkedin = textAt('linkedin');

    const message =
      company === ''
        ? t('Missing company name')
        : email === null && rawWebsite === null
          ? t('Needs an email or a website')
          : email !== null && !isPlausibleEmail(email)
            ? t('Invalid email: "{email}"', { email })
            : rawWebsite !== null && website === null
              ? t('Invalid website: "{website}"', { website: rawWebsite })
              : type === undefined
                ? t('Unknown partner type: "{type}"', { type: rawType ?? '' })
                : status === undefined
                  ? t('Unknown status: "{status}"', { status: rawStatus ?? '' })
                  : rawFollowUp !== null && nextFollowUp === null
                    ? t(
                        'Invalid follow-up date: "{date}" (use DD/MM/YYYY or YYYY-MM-DD)',
                        { date: rawFollowUp },
                      )
                    : !isRegistered && !NO_VALUES.includes(registered)
                      ? t('Registered must be yes or no, got "{value}"', {
                          value: registered,
                        })
                      : null;

    if (message !== null || type === undefined || status === undefined) {
      errors.push({ lineNumber, message: message ?? t('Invalid row') });

      return;
    }

    rows.push({
      lineNumber,
      company,
      website,
      contact: textAt('contact'),
      jobTitle: textAt('jobTitle'),
      email,
      linkedin: linkedin === null ? null : toWebUrl(linkedin),
      type,
      status,
      nextFollowUp,
      isRegistered,
    });
  });

  return { rows, errors, ignoredColumns };
};
