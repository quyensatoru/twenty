import {
  CLOSED_LEAD_STATUSES,
  INSTALLED_LEAD_STATUSES,
  OPEN_LEAD_STATUSES,
} from '../constants/lead-options';
import { type BdLead } from './bd-contact';
import { LEAD_SELECTION, type LeadRow, toBdLead } from './bd-contact-rows';
import { type RecordFilter } from './contact-list-query';
import { type ActivityLog } from './fetch-activity-logs';
import { countRecords, fetchPages } from './fetch-pages';
import { type LinkedContact, toLinkedContact } from './linked-contact';
import { type OutreachClient } from './outreach-client';

export type LeadSegment = 'mine' | 'open' | 'installed' | 'closed' | 'all';

export const LEAD_SEGMENTS: LeadSegment[] = [
  'mine',
  'open',
  'installed',
  'closed',
  'all',
];

export type LeadLogItem = {
  entry: BdLead & { shop: string | null; reachLaterUntil: string | null };
  linkedContact: LinkedContact | null;
};

type LeadLogRow = LeadRow & {
  shop: string | null;
  shopName: string | null;
  reachLaterUntil: string | null;
  prospect: {
    id: string;
    shopName: string | null;
    domain: string | null;
  } | null;
};

const LEAD_LOG_SELECTION = {
  ...LEAD_SELECTION,
  shop: true,
  shopName: true,
  reachLaterUntil: true,
  prospect: { id: true, shopName: true, domain: true },
};

// No member means nobody's leads, not everyone's.
const NO_MEMBER_ID = '00000000-0000-0000-0000-000000000000';

export const getLeadSegmentFilters = (
  segment: LeadSegment,
  currentMemberId: string | null,
): RecordFilter[] => {
  switch (segment) {
    case 'mine':
      return [
        { ownerId: { eq: currentMemberId ?? NO_MEMBER_ID } },
        { status: { in: OPEN_LEAD_STATUSES } },
      ];
    case 'open':
      return [{ status: { in: OPEN_LEAD_STATUSES } }];
    case 'installed':
      return [{ status: { in: INSTALLED_LEAD_STATUSES } }];
    case 'closed':
      return [{ status: { in: CLOSED_LEAD_STATUSES } }];
    case 'all':
      return [];
  }
};

const toLeadLogItem = (row: LeadLogRow): LeadLogItem => ({
  entry: {
    ...toBdLead(row),
    shop: row.shopName || row.shop || null,
    reachLaterUntil: row.reachLaterUntil,
  },
  linkedContact: toLinkedContact({ partner: null, prospect: row.prospect }),
});

export const fetchLeadLog = async (
  client: OutreachClient,
  {
    segment,
    limit,
    currentMemberId,
  }: { segment: LeadSegment; limit: number; currentMemberId: string | null },
): Promise<ActivityLog<LeadLogItem, LeadSegment>> => {
  const [{ rows, totalCount }, counts] = await Promise.all([
    fetchPages<LeadLogRow>(client, {
      plural: 'bdLeads',
      selection: LEAD_LOG_SELECTION,
      filters: getLeadSegmentFilters(segment, currentMemberId),
      orderBy: [
        { lastContactAt: 'DescNullsLast' },
        { claimedAt: 'DescNullsLast' },
      ],
      limit,
    }),
    Promise.all(
      LEAD_SEGMENTS.map((value) =>
        countRecords(
          client,
          'bdLeads',
          getLeadSegmentFilters(value, currentMemberId),
        ),
      ),
    ),
  ]);

  return {
    items: rows.map(toLeadLogItem),
    totalCount,
    counts: Object.fromEntries(
      LEAD_SEGMENTS.map((value, index) => [value, counts[index]]),
    ) as Record<LeadSegment, number>,
  };
};
