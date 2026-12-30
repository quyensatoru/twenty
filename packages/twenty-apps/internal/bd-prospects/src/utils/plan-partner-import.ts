import { t } from 'twenty-sdk/front-component';

import { type ParsedPartnerRow } from './parse-partner-csv';
import { type ProspectCsvRowError } from './parse-prospect-csv';

export type ExistingPartner = {
  name: string | null;
  email: string | null;
  website: string | null;
};

export type PartnerImportPlan = {
  newRows: ParsedPartnerRow[];
  duplicates: ProspectCsvRowError[];
};

// A row whose email or website is already taken, in the CRM or on an earlier
// line, is reported and left out: an import never edits an existing partner.
export const planPartnerImport = (
  rows: ParsedPartnerRow[],
  existingPartners: ExistingPartner[],
): PartnerImportPlan => {
  const holderByEmail = new Map<string, string>();
  const holderByWebsite = new Map<string, string>();
  const newRows: ParsedPartnerRow[] = [];
  const duplicates: ProspectCsvRowError[] = [];

  for (const { name, email, website } of existingPartners) {
    const holder = `${name || 'a partner'} in the CRM`;

    if (email) {
      holderByEmail.set(email.toLowerCase(), holder);
    }

    if (website) {
      holderByWebsite.set(website, holder);
    }
  }

  for (const row of rows) {
    const { lineNumber, email, website } = row;
    const emailHolder = email === null ? undefined : holderByEmail.get(email);
    const websiteHolder =
      website === null ? undefined : holderByWebsite.get(website);

    if (emailHolder !== undefined || websiteHolder !== undefined) {
      duplicates.push({
        lineNumber,
        message:
          emailHolder !== undefined
            ? t('Email {email} already belongs to {holder}', {
                email: email ?? '',
                holder: emailHolder,
              })
            : t('Website {website} already belongs to {holder}', {
                website: website ?? '',
                holder: websiteHolder ?? '',
              }),
      });
      continue;
    }

    const holder = t('{company} on line {line}', {
      company: row.company,
      line: lineNumber,
    });

    if (email !== null) {
      holderByEmail.set(email, holder);
    }

    if (website !== null) {
      holderByWebsite.set(website, holder);
    }

    newRows.push(row);
  }

  return { newRows, duplicates };
};
