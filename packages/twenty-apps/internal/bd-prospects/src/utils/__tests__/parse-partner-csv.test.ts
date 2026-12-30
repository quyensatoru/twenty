import { describe, expect, it } from 'vitest';

import { parsePartnerCsv } from '../parse-partner-csv';

describe('parsePartnerCsv', () => {
  it('reads every column of a CSV', () => {
    const { rows, errors } = parsePartnerCsv(
      'company,website,contact,jobTitle,email,linkedin,type,status,nextFollowUp,registered\n' +
        '"Acme, Inc",https://www.Acme.com/about,Jo,CEO,Jo@Acme.com,linkedin.com/in/jo,Tech partner,Soft no,15/01/2027,yes',
    );

    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        lineNumber: 2,
        company: 'Acme, Inc',
        website: 'acme.com',
        contact: 'Jo',
        jobTitle: 'CEO',
        email: 'jo@acme.com',
        linkedin: 'https://linkedin.com/in/jo',
        type: 'TECH_PARTNER',
        status: 'SOFT_NO',
        nextFollowUp: '2027-01-15',
        isRegistered: true,
      },
    ]);
  });

  it('reads cells pasted from a sheet, with its own header names', () => {
    const { rows, ignoredColumns } = parsePartnerCsv(
      'Tên công ty\tEmail\tTrạng thái\tScore\nAcme, Inc\tjo@acme.com\tInterested\t5\n\t\t\t\n',
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      company: 'Acme, Inc',
      email: 'jo@acme.com',
      status: 'INTERESTED',
      isRegistered: false,
    });
    expect(ignoredColumns).toEqual(['Score']);
  });

  it('reports each bad row with its line and keeps the good ones', () => {
    const { rows, errors } = parsePartnerCsv(
      [
        'company,website,email,type,status,nextFollowUp,registered',
        ',acme.com,,,,,',
        'No contact,,,,,,',
        'Bad email,,nope,,,,',
        'Bad site,not a site,,,,,',
        'Bad type,a.com,,Friend,,,',
        'Bad status,b.com,,,Maybe,,',
        'Bad date,c.com,,,,31/02/2027,',
        'Bad flag,d.com,,,,,perhaps',
        'Good,e.com,,,,,',
      ].join('\n'),
    );

    expect(rows.map((row) => row.company)).toEqual(['Good']);
    expect(errors.map((error) => error.lineNumber)).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9,
    ]);
  });

  it('needs a company column and a way to tell duplicates', () => {
    expect(parsePartnerCsv('email\na@b.com').errors[0].message).toContain(
      'company',
    );
    expect(parsePartnerCsv('company\nAcme').errors[0].message).toContain(
      'email or a website',
    );
  });
});
