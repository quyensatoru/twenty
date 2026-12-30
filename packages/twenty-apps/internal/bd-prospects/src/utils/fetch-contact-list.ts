import { type OutreachKind } from '../constants/outreach-options';
import { type BdContact, type BdContactType } from './bd-contact';
import {
  CONTACT_OBJECTS,
  type MerchantRow,
  type PartnerRow,
} from './bd-contact-rows';
import { type CalendarDay } from './calendar-day';
import { chunk } from './chunk';
import {
  buildContactFilters,
  buildContactOrder,
  buildDueDealFilter,
  buildSegmentFilter,
  CONTACT_SEGMENTS,
  type ContactListFilters,
  type ContactSegment,
  type ContactSort,
  type RecordFilter,
  type RecordOrder,
} from './contact-list-query';
import { toBdContact } from './fetch-bd-contact';
import { countRecords, fetchPages } from './fetch-pages';
import { type OutreachClient } from './outreach-client';

const DUE_DEAL_LIMIT = 1000;
const OUTREACH_CONTACT_CHUNK = 50;
const OUTREACH_LIMIT_PER_CHUNK = 400;
const RECENT_KIND_COUNT = 8;

export type ContactListItem = {
  contact: BdContact;
  recentKinds: OutreachKind[];
};

export type ContactList = {
  items: ContactListItem[];
  totalCount: number;
  counts: Record<ContactSegment, number>;
};

export const fetchDueMerchantIds = async (
  client: OutreachClient,
  today: CalendarDay,
): Promise<string[]> => {
  const { rows } = await fetchPages<{ prospectId: string | null }>(client, {
    plural: 'upsellDeals',
    selection: { prospectId: true },
    filters: buildDueDealFilter(today),
    orderBy: [{ nextFollowUpAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    limit: DUE_DEAL_LIMIT,
  });

  return [
    ...new Set(
      rows.flatMap(({ prospectId }) =>
        prospectId === null ? [] : [prospectId],
      ),
    ),
  ];
};

// Newest last, which is how the dots of a row read.
export const fetchRecentKinds = async (
  client: OutreachClient,
  type: BdContactType,
  contactIds: string[],
): Promise<Map<string, OutreachKind[]>> => {
  const { foreignKey } = CONTACT_OBJECTS[type];
  const kindsByContactId = new Map<string, OutreachKind[]>();
  const pages = await Promise.all(
    chunk(contactIds, OUTREACH_CONTACT_CHUNK).map((ids) =>
      fetchPages<Record<string, string | null> & { kind: OutreachKind | null }>(
        client,
        {
          plural: 'bdOutreaches',
          selection: { kind: true, [foreignKey]: true },
          filters: [{ [foreignKey]: { in: ids } }],
          orderBy: [{ sentAt: 'DescNullsLast' }, { id: 'AscNullsLast' }],
          limit: OUTREACH_LIMIT_PER_CHUNK,
        },
      ),
    ),
  );

  for (const row of pages.flatMap(({ rows }) => rows)) {
    const contactId = row[foreignKey];

    if (contactId === null || row.kind === null) {
      continue;
    }

    const kinds = kindsByContactId.get(contactId) ?? [];

    if (kinds.length < RECENT_KIND_COUNT) {
      kindsByContactId.set(contactId, [row.kind, ...kinds]);
    }
  }

  return kindsByContactId;
};

export const fetchContactsByFilter = async (
  client: OutreachClient,
  type: BdContactType,
  options: {
    filters: RecordFilter[];
    orderBy: RecordOrder;
    limit: number;
  },
) => {
  const { plural, selection } = CONTACT_OBJECTS[type];
  const { rows, totalCount } = await fetchPages<PartnerRow | MerchantRow>(
    client,
    { plural, selection, ...options },
  );

  return { contacts: rows.map((row) => toBdContact(type, row)), totalCount };
};

export const fetchContactList = async (
  client: OutreachClient,
  type: BdContactType,
  {
    segment,
    filters,
    sort,
    limit,
    today,
  }: {
    segment: ContactSegment;
    filters: ContactListFilters;
    sort: ContactSort;
    limit: number;
    today: CalendarDay;
  },
): Promise<ContactList> => {
  const { plural } = CONTACT_OBJECTS[type];
  const dueMerchantIds =
    type === 'prospect' ? await fetchDueMerchantIds(client, today) : [];
  const baseFilters = buildContactFilters(type, filters);
  const getSegmentFilters = (value: ContactSegment) => [
    ...baseFilters,
    ...buildSegmentFilter(type, value, { today, dueMerchantIds }),
  ];
  const [{ contacts, totalCount }, ...segmentCounts] = await Promise.all([
    fetchContactsByFilter(client, type, {
      filters: getSegmentFilters(segment),
      orderBy: buildContactOrder(type, sort),
      limit,
    }),
    ...CONTACT_SEGMENTS.map((value) =>
      countRecords(client, plural, getSegmentFilters(value)),
    ),
  ]);
  const kinds = await fetchRecentKinds(
    client,
    type,
    contacts.map(({ id }) => id),
  );

  return {
    items: contacts.map((contact) => ({
      contact,
      recentKinds: kinds.get(contact.id) ?? [],
    })),
    totalCount,
    counts: Object.fromEntries(
      CONTACT_SEGMENTS.map((value, index) => [value, segmentCounts[index]]),
    ) as Record<ContactSegment, number>,
  };
};
