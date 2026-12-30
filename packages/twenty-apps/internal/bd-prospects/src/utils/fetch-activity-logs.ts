import { type CallEntry, type OutreachEntry } from './bd-contact';
import {
  CALL_ROW_SELECTION,
  type CallRow,
  OUTREACH_ROW_SELECTION,
  type OutreachRow,
  readFullName,
  toCallEntry,
  toOutreachEntry,
} from './bd-contact-rows';
import { type RecordFilter } from './contact-list-query';
import { countRecords, fetchPages } from './fetch-pages';
import {
  LINKED_CONTACT_SELECTION,
  type LinkedContact,
  type LinkedContactRow,
  toLinkedContact,
} from './linked-contact';
import { type OutreachClient } from './outreach-client';

export type CallSegment =
  'upcoming' | 'needsOutcome' | 'held' | 'noShow' | 'all';
export type OutreachSegment =
  'all' | 'firstContact' | 'followUp' | 'reply' | 'linkedin' | 'bounced';

export type CallLogItem = {
  entry: CallEntry;
  linkedContact: LinkedContact | null;
  ownerName: string | null;
  // Who Lead Hub says was on the call, for one it could not link to a contact.
  guest: string | null;
  leadHubUrl: string | null;
};
export type OutreachLogItem = {
  entry: OutreachEntry;
  linkedContact: LinkedContact | null;
};

export type ActivityLog<TItem, TSegment extends string> = {
  items: TItem[];
  totalCount: number;
  counts: Record<TSegment, number>;
};

type CallLogRow = CallRow &
  LinkedContactRow & {
    owner: {
      name: { firstName: string | null; lastName: string | null } | null;
    } | null;
    guestName: string | null;
    guestEmail: string | null;
    leadHubUrl: { primaryLinkUrl: string | null } | null;
  };

const CALL_LOG_SELECTION = {
  ...CALL_ROW_SELECTION,
  ...LINKED_CONTACT_SELECTION,
  owner: { name: { firstName: true, lastName: true } },
  guestName: true,
  guestEmail: true,
  leadHubUrl: { primaryLinkUrl: true },
};

const toCallLogItem = (row: CallLogRow): CallLogItem => ({
  entry: toCallEntry(row),
  linkedContact: toLinkedContact(row),
  ownerName: readFullName(row.owner?.name) || null,
  guest: row.guestName || row.guestEmail || null,
  leadHubUrl: row.leadHubUrl?.primaryLinkUrl || null,
});

export const getCallSegmentFilters = (
  segment: CallSegment,
  now: Date,
): RecordFilter[] => {
  const nowInstant = now.toISOString();

  switch (segment) {
    case 'upcoming':
      return [
        { status: { eq: 'SCHEDULED' } },
        { or: [{ heldAt: { gte: nowInstant } }, { heldAt: { is: 'NULL' } }] },
      ];
    case 'needsOutcome':
      return [{ status: { eq: 'SCHEDULED' } }, { heldAt: { lt: nowInstant } }];
    case 'held':
      return [{ status: { eq: 'HELD' } }];
    case 'noShow':
      return [{ status: { eq: 'NO_SHOW' } }];
    case 'all':
      return [];
  }
};

export const CALL_SEGMENTS: CallSegment[] = [
  'upcoming',
  'needsOutcome',
  'held',
  'noShow',
  'all',
];

export const getOutreachSegmentFilters = (
  segment: OutreachSegment,
): RecordFilter[] => {
  switch (segment) {
    case 'all':
      return [];
    case 'firstContact':
      return [{ kind: { eq: 'FIRST_CONTACT' } }];
    case 'followUp':
      return [{ kind: { eq: 'FOLLOW_UP' } }];
    case 'reply':
      return [{ kind: { in: ['REPLY', 'INBOUND'] } }];
    case 'linkedin':
      return [{ channel: { eq: 'LINKEDIN' } }];
    case 'bounced':
      return [{ kind: { eq: 'BOUNCE' } }];
  }
};

export const OUTREACH_SEGMENTS: OutreachSegment[] = [
  'all',
  'firstContact',
  'followUp',
  'reply',
  'linkedin',
  'bounced',
];

const countSegments = async <TSegment extends string>(
  client: OutreachClient,
  plural: string,
  segments: TSegment[],
  getFilters: (segment: TSegment) => RecordFilter[],
): Promise<Record<TSegment, number>> => {
  const counts = await Promise.all(
    segments.map((segment) =>
      countRecords(client, plural, getFilters(segment)),
    ),
  );

  return Object.fromEntries(
    segments.map((segment, index) => [segment, counts[index]]),
  ) as Record<TSegment, number>;
};

export const fetchCallLog = async (
  client: OutreachClient,
  { segment, limit, now }: { segment: CallSegment; limit: number; now: Date },
): Promise<ActivityLog<CallLogItem, CallSegment>> => {
  // What comes first is what happens next, or what happened last.
  const heldAt = segment === 'upcoming' ? 'AscNullsLast' : 'DescNullsLast';
  const [{ rows, totalCount }, counts] = await Promise.all([
    fetchPages<CallLogRow>(client, {
      plural: 'bdCalls',
      selection: CALL_LOG_SELECTION,
      filters: getCallSegmentFilters(segment, now),
      orderBy: [{ heldAt }, { id: 'AscNullsLast' }],
      limit,
    }),
    countSegments(client, 'bdCalls', CALL_SEGMENTS, (value) =>
      getCallSegmentFilters(value, now),
    ),
  ]);

  return { items: rows.map(toCallLogItem), totalCount, counts };
};

export const fetchCallsByFilter = async (
  client: OutreachClient,
  filters: RecordFilter[],
  limit: number,
): Promise<CallLogItem[]> => {
  const { rows } = await fetchPages<CallLogRow>(client, {
    plural: 'bdCalls',
    selection: CALL_LOG_SELECTION,
    filters,
    orderBy: [{ heldAt: 'AscNullsLast' }, { id: 'AscNullsLast' }],
    limit,
  });

  return rows.map(toCallLogItem);
};

export const fetchOutreachLog = async (
  client: OutreachClient,
  { segment, limit }: { segment: OutreachSegment; limit: number },
): Promise<ActivityLog<OutreachLogItem, OutreachSegment>> => {
  const [{ rows, totalCount }, counts] = await Promise.all([
    fetchPages<OutreachRow & LinkedContactRow>(client, {
      plural: 'bdOutreaches',
      selection: { ...OUTREACH_ROW_SELECTION, ...LINKED_CONTACT_SELECTION },
      filters: getOutreachSegmentFilters(segment),
      orderBy: [{ sentAt: 'DescNullsLast' }, { id: 'AscNullsLast' }],
      limit,
    }),
    countSegments(
      client,
      'bdOutreaches',
      OUTREACH_SEGMENTS,
      getOutreachSegmentFilters,
    ),
  ]);

  return {
    items: rows.map((row) => ({
      entry: toOutreachEntry(row),
      linkedContact: toLinkedContact(row),
    })),
    totalCount,
    counts,
  };
};
