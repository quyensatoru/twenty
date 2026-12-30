import { chunk } from './chunk';
import { executeWithRetry } from './execute-with-retry';
import { normalizeDomain } from './normalize-domain';
import { type OutreachClient } from './outreach-client';

export type OutreachContact = {
  type: 'partner' | 'prospect';
  id: string;
};

const LOOKUP_CHUNK_SIZE = 50;
const LOOKUP_PAGE_SIZE = 200;

// A shared mailbox provider says nothing about which company wrote.
const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
  'mail.com',
  'zoho.com',
  'yandex.com',
  'qq.com',
  '163.com',
]);

const getCompanyDomain = (email: string): string | null => {
  const domain = normalizeDomain(email.split('@')[1] ?? '');

  return domain === null || PUBLIC_EMAIL_DOMAINS.has(domain) ? null : domain;
};

type PartnerNode = {
  id: string;
  email: { primaryEmail: string | null } | null;
  website: { primaryLinkUrl: string | null } | null;
};

type ProspectNode = {
  id: string;
  domain: string | null;
  email: { primaryEmail: string | null } | null;
  crispEmail: { primaryEmail: string | null } | null;
};

const setIfAbsent = (
  map: Map<string, OutreachContact>,
  key: string | null | undefined,
  contact: OutreachContact,
) => {
  const normalizedKey = key?.toLowerCase();

  if (normalizedKey && !map.has(normalizedKey)) {
    map.set(normalizedKey, contact);
  }
};

// An exact address wins over the company domain, and a partner wins over a
// merchant, since a partner record only exists because BD added it.
export const matchOutreachContacts = async (
  client: OutreachClient,
  emails: string[],
): Promise<Map<string, OutreachContact>> => {
  const uniqueEmails = [...new Set(emails)];
  const domains = [
    ...new Set(
      uniqueEmails
        .map(getCompanyDomain)
        .filter((domain): domain is string => domain !== null),
    ),
  ];
  const contactByEmail = new Map<string, OutreachContact>();
  const contactByDomain = new Map<string, OutreachContact>();
  const orderBy = [{ createdAt: 'AscNullsLast' }];

  for (const batch of chunk(uniqueEmails, LOOKUP_CHUNK_SIZE)) {
    const { bdPartners } = await executeWithRetry(() =>
      client.query<{ bdPartners: { edges: { node: PartnerNode }[] } }>({
        bdPartners: {
          __args: {
            filter: { email: { primaryEmail: { in: batch } } },
            first: LOOKUP_PAGE_SIZE,
            orderBy,
          },
          edges: { node: { id: true, email: { primaryEmail: true } } },
        },
      }),
    );

    for (const { node } of bdPartners.edges) {
      setIfAbsent(contactByEmail, node.email?.primaryEmail, {
        type: 'partner',
        id: node.id,
      });
    }
  }

  for (const batch of chunk(domains, LOOKUP_CHUNK_SIZE)) {
    const { bdPartners } = await executeWithRetry(() =>
      client.query<{ bdPartners: { edges: { node: PartnerNode }[] } }>({
        bdPartners: {
          __args: {
            filter: {
              website: {
                primaryLinkUrl: {
                  in: batch.flatMap((domain) => [domain, `https://${domain}`]),
                },
              },
            },
            first: LOOKUP_PAGE_SIZE,
            orderBy,
          },
          edges: { node: { id: true, website: { primaryLinkUrl: true } } },
        },
      }),
    );

    for (const { node } of bdPartners.edges) {
      setIfAbsent(
        contactByDomain,
        normalizeDomain(node.website?.primaryLinkUrl ?? ''),
        { type: 'partner', id: node.id },
      );
    }
  }

  for (const batch of chunk(uniqueEmails, LOOKUP_CHUNK_SIZE)) {
    const batchDomains = batch
      .map(getCompanyDomain)
      .filter((domain): domain is string => domain !== null);
    const { prospects } = await executeWithRetry(() =>
      client.query<{ prospects: { edges: { node: ProspectNode }[] } }>({
        prospects: {
          __args: {
            filter: {
              or: [
                { email: { primaryEmail: { in: batch } } },
                { crispEmail: { primaryEmail: { in: batch } } },
                ...(batchDomains.length > 0
                  ? [{ domain: { in: batchDomains } }]
                  : []),
              ],
            },
            first: LOOKUP_PAGE_SIZE,
            orderBy,
          },
          edges: {
            node: {
              id: true,
              domain: true,
              email: { primaryEmail: true },
              crispEmail: { primaryEmail: true },
            },
          },
        },
      }),
    );

    for (const { node } of prospects.edges) {
      const contact: OutreachContact = { type: 'prospect', id: node.id };

      setIfAbsent(contactByEmail, node.email?.primaryEmail, contact);
      setIfAbsent(contactByEmail, node.crispEmail?.primaryEmail, contact);
      setIfAbsent(contactByDomain, node.domain, contact);
    }
  }

  const contactByRequestedEmail = new Map<string, OutreachContact>();

  for (const email of uniqueEmails) {
    const contact =
      contactByEmail.get(email) ??
      contactByDomain.get(getCompanyDomain(email) ?? '');

    if (contact !== undefined) {
      contactByRequestedEmail.set(email, contact);
    }
  }

  return contactByRequestedEmail;
};
