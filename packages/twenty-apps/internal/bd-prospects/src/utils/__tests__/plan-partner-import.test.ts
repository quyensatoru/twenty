import { describe, expect, it } from 'vitest';

import { type ParsedPartnerRow } from '../parse-partner-csv';
import { planPartnerImport } from '../plan-partner-import';

const buildRow = (row: Partial<ParsedPartnerRow>): ParsedPartnerRow => ({
  lineNumber: 2,
  company: 'Acme',
  website: null,
  contact: null,
  jobTitle: null,
  email: null,
  linkedin: null,
  type: null,
  status: null,
  nextFollowUp: null,
  isRegistered: false,
  ...row,
});

describe('planPartnerImport', () => {
  it('leaves out rows whose email or website is in the CRM', () => {
    const { newRows, duplicates } = planPartnerImport(
      [
        buildRow({ lineNumber: 2, email: 'jo@acme.com' }),
        buildRow({ lineNumber: 3, website: 'beta.com' }),
        buildRow({ lineNumber: 4, email: 'new@gamma.com' }),
      ],
      [
        { name: 'Acme', email: 'Jo@acme.com', website: null },
        { name: 'Beta', email: null, website: 'beta.com' },
      ],
    );

    expect(newRows.map((row) => row.lineNumber)).toEqual([4]);
    expect(duplicates).toEqual([
      {
        lineNumber: 2,
        message: 'Email jo@acme.com already belongs to Acme in the CRM',
      },
      {
        lineNumber: 3,
        message: 'Website beta.com already belongs to Beta in the CRM',
      },
    ]);
  });

  it('keeps the first of two rows sharing a website in the file', () => {
    const { newRows, duplicates } = planPartnerImport(
      [
        buildRow({ lineNumber: 2, website: 'acme.com', email: 'a@acme.com' }),
        buildRow({ lineNumber: 3, website: 'acme.com', email: 'b@acme.com' }),
      ],
      [],
    );

    expect(newRows.map((row) => row.lineNumber)).toEqual([2]);
    expect(duplicates[0].message).toBe(
      'Website acme.com already belongs to Acme on line 2',
    );
  });

  it('does not treat empty values as duplicates of each other', () => {
    expect(
      planPartnerImport(
        [
          buildRow({ lineNumber: 2, email: 'a@acme.com' }),
          buildRow({ lineNumber: 3, email: 'b@beta.com' }),
        ],
        [{ name: 'Old', email: '', website: '' }],
      ).duplicates,
    ).toEqual([]);
  });
});
