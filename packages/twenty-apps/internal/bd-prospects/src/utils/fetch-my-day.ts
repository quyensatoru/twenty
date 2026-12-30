import {
  type BdContact,
  type BdContactType,
  getFollowUpDay,
  isContactClosed,
  isWaitingForAnswer,
} from './bd-contact';
import { CONTACT_OBJECTS } from './bd-contact-rows';
import { addDays, fromCalendarDay, toCalendarDay } from './calendar-day';
import {
  buildDueDealFilter,
  buildOpenPartnerFilter,
  isInIds,
  type RecordFilter,
  type RecordOrder,
} from './contact-list-query';
import { type CallLogItem, fetchCallsByFilter } from './fetch-activity-logs';
import { fetchContactsByFilter } from './fetch-contact-list';
import { fetchPages } from './fetch-pages';
import { type OutreachClient } from './outreach-client';

export const MY_DAY_GROUP_LIMIT = 100;
const RECENT_MESSAGE_LIMIT = 200;
const INBOUND_DAYS = 30;

export type WaitingItem = {
  contact: BdContact;
  receivedAt: string;
  subject: string;
};

export type MyDay = {
  waiting: WaitingItem[];
  due: BdContact[];
  bounced: BdContact[];
  calls: CallLogItem[];
};

type IncomingRow = {
  name: string | null;
  sentAt: string | null;
  partnerId: string | null;
  prospectId: string | null;
};

const CONTACT_TYPES: BdContactType[] = ['partner', 'prospect'];

// Work nobody owns shows up for everyone rather than for no one.
const buildScopeFilter = (memberId: string | null): RecordFilter[] =>
  memberId === null
    ? []
    : [{ or: [{ ownerId: { eq: memberId } }, { ownerId: { is: 'NULL' } }] }];

const isInScope = (contact: BdContact, memberId: string | null) =>
  memberId === null || contact.ownerId === null || contact.ownerId === memberId;

const getContactKey = ({ type, id }: Pick<BdContact, 'type' | 'id'>) =>
  `${type}:${id}`;

const fetchIncomingMessages = async (
  client: OutreachClient,
  filters: RecordFilter[],
): Promise<IncomingRow[]> => {
  const { rows } = await fetchPages<IncomingRow>(client, {
    plural: 'bdOutreaches',
    selection: { name: true, sentAt: true, partnerId: true, prospectId: true },
    filters,
    orderBy: [{ sentAt: 'DescNullsLast' }, { id: 'AscNullsLast' }],
    limit: RECENT_MESSAGE_LIMIT,
  });

  return rows;
};

// The latest message per contact; rows come newest first.
const indexByContact = (rows: IncomingRow[]) => {
  const messages = new Map<string, { receivedAt: string; subject: string }>();

  for (const { name, sentAt, partnerId, prospectId } of rows) {
    const key = partnerId
      ? getContactKey({ type: 'partner', id: partnerId })
      : prospectId
        ? getContactKey({ type: 'prospect', id: prospectId })
        : null;

    if (key !== null && sentAt !== null && !messages.has(key)) {
      messages.set(key, { receivedAt: sentAt, subject: name ?? '' });
    }
  }

  return messages;
};

const fetchByIds = async (
  client: OutreachClient,
  type: BdContactType,
  ids: string[],
): Promise<BdContact[]> =>
  ids.length === 0
    ? []
    : (
        await fetchContactsByFilter(client, type, {
          filters: [isInIds(ids)],
          orderBy: [{ id: 'AscNullsLast' }],
          limit: ids.length,
        })
      ).contacts;

const fetchWaiting = async (
  client: OutreachClient,
  memberId: string | null,
  now: Date,
): Promise<WaitingItem[]> => {
  const inboundSince = new Date(now);

  inboundSince.setDate(inboundSince.getDate() - INBOUND_DAYS);

  // Someone who wrote to us first is no "reply" and leaves no mark on the
  // contact, so those come from the log.
  const [inboundRows, ...replied] = await Promise.all([
    fetchIncomingMessages(client, [
      { kind: { eq: 'INBOUND' } },
      { sentAt: { gte: inboundSince.toISOString() } },
    ]),
    ...CONTACT_TYPES.map((type) =>
      fetchContactsByFilter(client, type, {
        filters: [{ hasReplied: { eq: true } }, ...buildScopeFilter(memberId)],
        orderBy: [{ lastRepliedAt: 'DescNullsLast' }, { id: 'AscNullsLast' }],
        limit: RECENT_MESSAGE_LIMIT,
      }),
    ),
  ]);
  const inbound = indexByContact(inboundRows);
  const inboundContacts = await Promise.all(
    CONTACT_TYPES.map((type) =>
      fetchByIds(
        client,
        type,
        [...inbound.keys()].flatMap((key) =>
          key.startsWith(`${type}:`) ? [key.slice(type.length + 1)] : [],
        ),
      ),
    ),
  );
  const items = new Map<string, WaitingItem>();
  const add = (contact: BdContact, receivedAt: string | null) => {
    if (
      receivedAt !== null &&
      isInScope(contact, memberId) &&
      isWaitingForAnswer(contact, receivedAt)
    ) {
      items.set(getContactKey(contact), { contact, receivedAt, subject: '' });
    }
  };

  inboundContacts
    .flat()
    .forEach((contact) =>
      add(contact, inbound.get(getContactKey(contact))?.receivedAt ?? null),
    );
  replied
    .flatMap(({ contacts }) => contacts)
    .forEach((contact) => add(contact, contact.lastRepliedAt));

  const getIds = (type: BdContactType) =>
    [...items.values()].flatMap(({ contact }) =>
      contact.type === type ? [contact.id] : [],
    );
  const linkFilters = CONTACT_TYPES.flatMap((type) => {
    const ids = getIds(type);

    return ids.length === 0
      ? []
      : [{ [CONTACT_OBJECTS[type].foreignKey]: { in: ids } }];
  });
  const subjects =
    linkFilters.length === 0
      ? new Map()
      : indexByContact(
          await fetchIncomingMessages(client, [
            { kind: { in: ['REPLY', 'INBOUND'] } },
            { or: linkFilters },
          ]),
        );

  return [...items.entries()]
    .map(([key, item]) => ({
      ...item,
      subject: subjects.get(key)?.subject ?? '',
    }))
    .sort(
      (first, second) =>
        Date.parse(first.receivedAt) - Date.parse(second.receivedAt),
    );
};

const fetchDue = async (
  client: OutreachClient,
  memberId: string | null,
  now: Date,
): Promise<BdContact[]> => {
  const today = toCalendarDay(now);
  const scope = buildScopeFilter(memberId);
  const orderBy: RecordOrder = [
    { nextFollowUpAt: 'AscNullsLast' },
    { id: 'AscNullsLast' },
  ];
  const [partners, deals] = await Promise.all([
    fetchContactsByFilter(client, 'partner', {
      filters: [
        { nextFollowUpAt: { lte: today } },
        buildOpenPartnerFilter(),
        ...scope,
      ],
      orderBy,
      limit: MY_DAY_GROUP_LIMIT,
    }),
    fetchPages<{ prospectId: string | null }>(client, {
      plural: 'upsellDeals',
      selection: { prospectId: true },
      filters: [...buildDueDealFilter(today), ...scope],
      orderBy,
      limit: MY_DAY_GROUP_LIMIT,
    }),
  ]);
  const merchants = await fetchByIds(client, 'prospect', [
    ...new Set(
      deals.rows.flatMap(({ prospectId }) =>
        prospectId === null ? [] : [prospectId],
      ),
    ),
  ]);

  return [...partners.contacts, ...merchants].sort((first, second) =>
    (getFollowUpDay(first) ?? '').localeCompare(getFollowUpDay(second) ?? ''),
  );
};

const fetchBounced = async (
  client: OutreachClient,
  memberId: string | null,
): Promise<BdContact[]> => {
  const pages = await Promise.all(
    CONTACT_TYPES.map((type) =>
      fetchContactsByFilter(client, type, {
        filters: [{ hasBounced: { eq: true } }, ...buildScopeFilter(memberId)],
        orderBy: [{ lastEmailedAt: 'DescNullsLast' }, { id: 'AscNullsLast' }],
        limit: MY_DAY_GROUP_LIMIT,
      }),
    ),
  );

  return pages
    .flatMap(({ contacts }) => contacts)
    .filter((contact) => !isContactClosed(contact));
};

// Today's calls, and the earlier ones nobody gave an outcome.
const fetchCalls = (
  client: OutreachClient,
  memberId: string | null,
  now: Date,
): Promise<CallLogItem[]> => {
  const today = toCalendarDay(now);
  const startOfDay = fromCalendarDay(today).toISOString();
  const endOfDay = fromCalendarDay(addDays(today, 1)).toISOString();

  return fetchCallsByFilter(
    client,
    [
      { heldAt: { lt: endOfDay } },
      { not: { status: { eq: 'CANCELLED' } } },
      {
        or: [{ heldAt: { gte: startOfDay } }, { status: { eq: 'SCHEDULED' } }],
      },
      ...buildScopeFilter(memberId),
    ],
    MY_DAY_GROUP_LIMIT,
  );
};

// `memberId` null reads the whole team's day. A contact shows once, under the
// most pressing reason.
export const fetchMyDay = async (
  client: OutreachClient,
  memberId: string | null,
  now: Date,
): Promise<MyDay> => {
  const [waiting, due, bounced, calls] = await Promise.all([
    fetchWaiting(client, memberId, now),
    fetchDue(client, memberId, now),
    fetchBounced(client, memberId),
    fetchCalls(client, memberId, now),
  ]);
  const waitingKeys = new Set(
    waiting.map(({ contact }) => getContactKey(contact)),
  );
  const bouncedKeys = new Set(bounced.map(getContactKey));

  return {
    waiting,
    due: due.filter(
      (contact) =>
        !waitingKeys.has(getContactKey(contact)) &&
        !bouncedKeys.has(getContactKey(contact)),
    ),
    bounced: bounced.filter(
      (contact) => !waitingKeys.has(getContactKey(contact)),
    ),
    calls,
  };
};
