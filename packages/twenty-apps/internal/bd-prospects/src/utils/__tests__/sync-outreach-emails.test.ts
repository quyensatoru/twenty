import { beforeEach, describe, expect, it, vi } from 'vitest';

import { syncOutreachEmails } from '../sync-outreach-emails';

vi.mock('../execute-with-retry', () => ({
  executeWithRetry: (operation: () => unknown) => operation(),
}));

type Row = Record<string, unknown> & { id: string };

const page = (rows: unknown[]) => ({
  edges: rows.map((node) => ({ node })),
  pageInfo: { hasNextPage: false, endCursor: '' },
});

const message = (
  id: string,
  day: number,
  direction: 'INCOMING' | 'OUTGOING',
  from: string,
  to: string[],
  threadId = 'thread',
) => ({
  id,
  subject: `Subject ${id}`,
  receivedAt: `2026-12-0${day}T02:00:00.000Z`,
  messageThreadId: threadId,
  messageParticipants: page([
    { role: 'FROM', handle: from },
    ...to.map((handle) => ({ role: 'TO', handle })),
  ]),
  messageChannelMessageAssociations: page([{ direction }]),
});

const NO_TOTALS = {
  emailsSent: 0,
  lastEmailedAt: null,
  hasReplied: false,
  lastRepliedAt: null,
  hasBounced: false,
};

let messages: unknown[];
let partners: Row[];
let prospects: Row[];
let outreaches: Map<string, Row>;

const client = {
  query: async <TResult>(request: Record<string, unknown>) => {
    const [name] = Object.keys(request);
    const { filter } = (request[name] as { __args: { filter: never } }).__args;
    const has = (value: unknown) =>
      typeof value === 'string' &&
      value !== '' &&
      JSON.stringify(filter).includes(`"${value}"`);

    const rowsByName: Record<string, () => unknown[]> = {
      messages: () => messages,
      bdPartners: () =>
        partners.filter(
          ({ id, email, website }) =>
            has(id) ||
            has((email as { primaryEmail: string }).primaryEmail) ||
            has((website as { primaryLinkUrl: string }).primaryLinkUrl),
        ),
      prospects: () =>
        prospects.filter(({ id, domain }) => has(id) || has(domain)),
      bdOutreaches: () =>
        [...outreaches.values()].filter(
          ({ partnerId, prospectId, threadId }) =>
            has(partnerId) || has(prospectId) || has(threadId),
        ),
    };

    return { [name]: page(rowsByName[name]()) } as TResult;
  },
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    const [name] = Object.keys(request);
    const { id, data } = (request[name] as { __args: never }).__args as {
      id: string;
      data: never;
    };

    if (name === 'createBdOutreaches') {
      (data as Row[]).forEach((row) =>
        outreaches.set(row.id, {
          partnerId: null,
          prospectId: null,
          ...row,
        }),
      );
    } else {
      Object.assign(
        [...partners, ...prospects].find((row) => row.id === id) ?? {},
        data,
      );
    }
  }),
};

const sync = () => syncOutreachEmails({ client, since: '2026-12-01' });
const kinds = () =>
  [...outreaches.values()]
    .sort((first, second) =>
      String(first.sentAt).localeCompare(String(second.sentAt)),
    )
    .map(({ kind }) => kind);

beforeEach(() => {
  client.mutation.mockClear();
  outreaches = new Map();
  messages = [];
  partners = [
    {
      id: 'acme',
      email: { primaryEmail: 'jo@acme.com' },
      website: { primaryLinkUrl: 'acme.com' },
      ...NO_TOTALS,
    },
  ];
  prospects = [
    {
      id: 'shop',
      domain: 'shop.com',
      email: null,
      crispEmail: null,
      ...NO_TOTALS,
    },
  ];
});

describe('syncOutreachEmails', () => {
  it('logs the exchange and writes the totals on the partner', async () => {
    messages = [
      message('m1', 1, 'OUTGOING', 'bd@us.com', ['jo@acme.com']),
      message('m2', 2, 'OUTGOING', 'bd@us.com', ['jo@acme.com']),
      message('m3', 3, 'INCOMING', 'boss@acme.com', ['bd@us.com']),
      message('m4', 3, 'OUTGOING', 'bd@us.com', ['stranger@gmail.com']),
    ];

    await sync();

    expect(kinds()).toEqual(['FIRST_CONTACT', 'FOLLOW_UP', 'REPLY']);
    expect(partners[0]).toMatchObject({ emailsSent: 2, hasReplied: true });
  });

  it('writes nothing the second time', async () => {
    messages = [message('m1', 1, 'OUTGOING', 'bd@us.com', ['jo@acme.com'])];
    await sync();
    client.mutation.mockClear();

    expect(await sync()).toMatchObject({ emailsWritten: 0 });
    expect(client.mutation).not.toHaveBeenCalled();
  });

  it('logs one email once for two people of the same company', async () => {
    messages = [
      message('m1', 1, 'OUTGOING', 'bd@us.com', ['jo@acme.com', 'li@acme.com']),
    ];

    await sync();

    expect(kinds()).toEqual(['FIRST_CONTACT']);
  });

  it('renumbers logged emails when an older one is synced later', async () => {
    messages = [message('m2', 2, 'OUTGOING', 'bd@us.com', ['jo@acme.com'])];
    await sync();
    messages = [message('m1', 1, 'OUTGOING', 'bd@us.com', ['jo@acme.com'])];
    await sync();

    expect(kinds()).toEqual(['FIRST_CONTACT', 'FOLLOW_UP']);
  });

  it('puts a bounce on the contact last written to in that thread', async () => {
    messages = [
      message('m1', 1, 'OUTGOING', 'bd@us.com', ['hi@shop.com'], 'shop-thread'),
    ];
    await sync();
    messages = [
      message(
        'm2',
        2,
        'INCOMING',
        'mailer-daemon@googlemail.com',
        ['bd@us.com'],
        'shop-thread',
      ),
    ];
    await sync();

    expect(kinds()).toEqual(['FIRST_CONTACT', 'BOUNCE']);
    expect(prospects[0]).toMatchObject({ emailsSent: 1, hasBounced: true });
  });
});
