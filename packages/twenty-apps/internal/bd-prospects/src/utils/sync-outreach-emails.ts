import { type OutreachKind } from '../constants/outreach-options';
import { type Connection } from './api-types';
import { chunk } from './chunk';
import {
  classifyOutreachEmails,
  type ClassifiedOutreachEmail,
  getDirectionOfKind,
  type OutreachEmail,
  type OutreachEmailTotals,
  summarizeOutreachEmails,
} from './classify-outreach-emails';
import { computeUuidV5 } from './compute-uuid-v5';
import { executeWithRetry } from './execute-with-retry';
import {
  matchOutreachContacts,
  type OutreachContact,
} from './match-outreach-contacts';
import { type OutreachClient } from './outreach-client';
import {
  type OutreachMessage,
  readOutreachMessage,
  type SyncedMessage,
} from './read-outreach-message';

// Derived from message + contact, so rescanning the same mailbox rewrites the
// same rows. Changing this namespace logs every email a second time.
const OUTREACH_ID_NAMESPACE = '6f7c2b0e-52a5-4c56-9a0d-0f3a5c1be4d7';
const MESSAGE_PAGE_SIZE = 100;
const PARTICIPANTS_PER_MESSAGE = 50;
const OUTREACH_PAGE_SIZE = 200;
const CONTACT_CHUNK_SIZE = 20;
const WRITE_BATCH_SIZE = 50;

type OutreachRow = {
  id: string;
  name: string | null;
  kind: OutreachKind | null;
  followUpNumber: number | null;
  sentAt: string | null;
  contactEmail: string | null;
  messageId: string | null;
  threadId: string | null;
  partnerId: string | null;
  prospectId: string | null;
};

type TotalsRow = OutreachEmailTotals & { id: string };

export type OutreachSyncSummary = {
  messagesRead: number;
  emailsWritten: number;
  contactsUpdated: number;
};

const OUTREACH_SELECTION = {
  id: true,
  name: true,
  kind: true,
  followUpNumber: true,
  sentAt: true,
  contactEmail: true,
  messageId: true,
  threadId: true,
  partnerId: true,
  prospectId: true,
};

const getContactKey = ({ type, id }: OutreachContact) => `${type}:${id}`;

const getRowContact = (row: OutreachRow): OutreachContact | null => {
  if (row.partnerId) {
    return { type: 'partner', id: row.partnerId };
  }

  return row.prospectId ? { type: 'prospect', id: row.prospectId } : null;
};

const isSameInstant = (first: string | null, second: string | null) =>
  first === null || second === null
    ? first === second
    : Date.parse(first) === Date.parse(second);

const readMessagesSince = async (client: OutreachClient, since: string) => {
  const messages: OutreachMessage[] = [];
  let messagesRead = 0;
  let after: string | undefined;

  do {
    const { messages: page } = await executeWithRetry(() =>
      client.query<{ messages: Connection<SyncedMessage> }>({
        messages: {
          __args: {
            filter: {
              and: [
                { createdAt: { gte: since } },
                { not: { isDraft: { eq: true } } },
              ],
            },
            first: MESSAGE_PAGE_SIZE,
            after,
            orderBy: [{ createdAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
          },
          edges: {
            node: {
              id: true,
              subject: true,
              receivedAt: true,
              messageThreadId: true,
              messageParticipants: {
                __args: { first: PARTICIPANTS_PER_MESSAGE },
                edges: { node: { role: true, handle: true } },
              },
              messageChannelMessageAssociations: {
                edges: { node: { direction: true } },
              },
            },
          },
          pageInfo: { hasNextPage: true, endCursor: true },
        },
      }),
    );

    messagesRead += page.edges.length;

    for (const { node } of page.edges) {
      const message = readOutreachMessage(node);

      if (message !== null) {
        messages.push(message);
      }
    }

    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : undefined;
  } while (after !== undefined);

  return { messages, messagesRead };
};

const readOutreachRows = async (
  client: OutreachClient,
  field: 'partnerId' | 'prospectId' | 'threadId',
  values: string[],
): Promise<OutreachRow[]> => {
  const rows: OutreachRow[] = [];

  for (const batch of chunk(values, CONTACT_CHUNK_SIZE)) {
    let after: string | undefined;

    do {
      const { bdOutreaches } = await executeWithRetry(() =>
        client.query<{ bdOutreaches: Connection<OutreachRow> }>({
          bdOutreaches: {
            __args: {
              filter: {
                and: [{ channel: { eq: 'EMAIL' } }, { [field]: { in: batch } }],
              },
              first: OUTREACH_PAGE_SIZE,
              after,
              orderBy: [{ id: 'AscNullsLast' }],
            },
            edges: { node: OUTREACH_SELECTION },
            pageInfo: { hasNextPage: true, endCursor: true },
          },
        }),
      );

      rows.push(...bdOutreaches.edges.map(({ node }) => node));
      after = bdOutreaches.pageInfo.hasNextPage
        ? bdOutreaches.pageInfo.endCursor
        : undefined;
    } while (after !== undefined);
  }

  return rows;
};

const toOutreachEmail = (row: OutreachRow): OutreachEmail | null =>
  row.kind === null || row.sentAt === null || row.messageId === null
    ? null
    : {
        id: row.id,
        messageId: row.messageId,
        threadId: row.threadId,
        sentAt: row.sentAt,
        direction: getDirectionOfKind(row.kind),
        subject: row.name ?? '',
        contactEmail: row.contactEmail ?? '',
      };

const isRowUpToDate = (
  row: OutreachRow | undefined,
  email: ClassifiedOutreachEmail,
) =>
  row !== undefined &&
  row.kind === email.kind &&
  row.followUpNumber === email.followUpNumber &&
  row.name === email.subject &&
  isSameInstant(row.sentAt, email.sentAt);

type ContactHistory = {
  contact: OutreachContact;
  emailById: Map<string, OutreachEmail>;
};

const addEmail = (
  histories: Map<string, ContactHistory>,
  contact: OutreachContact,
  message: OutreachMessage,
  contactEmail: string,
) => {
  const key = getContactKey(contact);
  const history = histories.get(key) ?? { contact, emailById: new Map() };
  const id = computeUuidV5(
    OUTREACH_ID_NAMESPACE,
    `${message.messageId}:${contact.id}`,
  );

  history.emailById.set(id, {
    id,
    messageId: message.messageId,
    threadId: message.threadId,
    sentAt: message.sentAt,
    direction: message.direction,
    subject: message.subject,
    contactEmail,
  });
  histories.set(key, history);
};

// A bounce comes from the mail server, so the contact is the last one written
// to in the same thread before it.
const findBouncedEmail = (
  bounce: OutreachMessage,
  histories: Map<string, ContactHistory>,
  loggedRows: OutreachRow[],
) => {
  const candidates = [
    ...[...histories.values()].flatMap(({ contact, emailById }) =>
      [...emailById.values()].map((email) => ({ contact, email })),
    ),
    ...loggedRows.flatMap((row) => {
      const contact = getRowContact(row);
      const email = toOutreachEmail(row);

      return contact && email ? [{ contact, email }] : [];
    }),
  ].filter(
    ({ email }) =>
      email.direction === 'OUTGOING' &&
      email.threadId === bounce.threadId &&
      Date.parse(email.sentAt) <= Date.parse(bounce.sentAt),
  );

  return candidates.sort(
    (first, second) =>
      Date.parse(second.email.sentAt) - Date.parse(first.email.sentAt),
  )[0];
};

const updateTotals = async (
  client: OutreachClient,
  type: OutreachContact['type'],
  totalsById: Map<string, OutreachEmailTotals>,
): Promise<number> => {
  const plural = type === 'partner' ? 'bdPartners' : 'prospects';
  const mutationName =
    type === 'partner' ? 'updateBdPartner' : 'updateProspect';
  let updated = 0;

  for (const ids of chunk([...totalsById.keys()], OUTREACH_PAGE_SIZE)) {
    const result = await executeWithRetry(() =>
      client.query<Record<string, Connection<TotalsRow>>>({
        [plural]: {
          __args: { filter: { id: { in: ids } }, first: OUTREACH_PAGE_SIZE },
          edges: {
            node: {
              id: true,
              emailsSent: true,
              lastEmailedAt: true,
              hasReplied: true,
              lastRepliedAt: true,
              hasBounced: true,
            },
          },
        },
      }),
    );

    for (const { node } of result[plural].edges) {
      const totals = totalsById.get(node.id);

      if (
        totals === undefined ||
        (node.emailsSent === totals.emailsSent &&
          node.hasReplied === totals.hasReplied &&
          node.hasBounced === totals.hasBounced &&
          isSameInstant(node.lastEmailedAt, totals.lastEmailedAt) &&
          isSameInstant(node.lastRepliedAt, totals.lastRepliedAt))
      ) {
        continue;
      }

      await executeWithRetry(() =>
        client.mutation({
          [mutationName]: {
            __args: { id: node.id, data: totals },
            id: true,
          },
        }),
      );
      updated += 1;
    }
  }

  return updated;
};

export const syncOutreachEmails = async ({
  client,
  since,
}: {
  client: OutreachClient;
  since: string;
}): Promise<OutreachSyncSummary> => {
  const { messages, messagesRead } = await readMessagesSince(client, since);
  const contactByEmail = await matchOutreachContacts(
    client,
    messages.flatMap(({ contactEmails }) => contactEmails),
  );
  const histories = new Map<string, ContactHistory>();

  for (const message of messages) {
    for (const contactEmail of message.contactEmails) {
      const contact = contactByEmail.get(contactEmail);

      if (contact !== undefined) {
        addEmail(histories, contact, message, contactEmail);
      }
    }
  }

  const bounces = messages.filter(
    ({ direction, threadId }) => direction === 'BOUNCE' && threadId !== null,
  );
  const bouncedThreadRows = await readOutreachRows(client, 'threadId', [
    ...new Set(bounces.map(({ threadId }) => threadId as string)),
  ]);

  for (const bounce of bounces) {
    const bounced = findBouncedEmail(bounce, histories, bouncedThreadRows);

    if (bounced !== undefined) {
      addEmail(histories, bounced.contact, bounce, bounced.email.contactEmail);
    }
  }

  const getContactIds = (type: OutreachContact['type']) =>
    [...histories.values()]
      .filter(({ contact }) => contact.type === type)
      .map(({ contact }) => contact.id);
  const loggedRows = [
    ...(await readOutreachRows(client, 'partnerId', getContactIds('partner'))),
    ...(await readOutreachRows(
      client,
      'prospectId',
      getContactIds('prospect'),
    )),
  ];
  const rowById = new Map(loggedRows.map((row) => [row.id, row]));

  for (const row of loggedRows) {
    const contact = getRowContact(row);
    const email = toOutreachEmail(row);
    const history =
      contact === null ? undefined : histories.get(getContactKey(contact));

    if (history && email && !history.emailById.has(email.id)) {
      history.emailById.set(email.id, email);
    }
  }

  const changes: Record<string, unknown>[] = [];
  const totalsByType = {
    partner: new Map<string, OutreachEmailTotals>(),
    prospect: new Map<string, OutreachEmailTotals>(),
  };

  for (const { contact, emailById } of histories.values()) {
    const emails = classifyOutreachEmails([...emailById.values()]);

    totalsByType[contact.type].set(contact.id, summarizeOutreachEmails(emails));

    for (const email of emails) {
      if (!isRowUpToDate(rowById.get(email.id), email)) {
        changes.push({
          id: email.id,
          name: email.subject,
          channel: 'EMAIL',
          kind: email.kind,
          followUpNumber: email.followUpNumber,
          sentAt: email.sentAt,
          contactEmail: email.contactEmail,
          messageId: email.messageId,
          threadId: email.threadId,
          [`${contact.type}Id`]: contact.id,
        });
      }
    }
  }

  for (const batch of chunk(changes, WRITE_BATCH_SIZE)) {
    await executeWithRetry(() =>
      client.mutation({
        createBdOutreaches: {
          __args: { data: batch, upsert: true },
          id: true,
        },
      }),
    );
  }

  return {
    messagesRead,
    emailsWritten: changes.length,
    contactsUpdated:
      (await updateTotals(client, 'partner', totalsByType.partner)) +
      (await updateTotals(client, 'prospect', totalsByType.prospect)),
  };
};
