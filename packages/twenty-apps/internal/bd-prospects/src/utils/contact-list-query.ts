import { PARTNER_CLOSED_STATUSES } from '../constants/partner-options';
import { UPSELL_DEAL_CLOSED_STAGES } from '../constants/pipeline-stages';
import { SELLABLE_APPS } from '../constants/registered-apps';
import { HIGH_VALUE_SHOPIFY_PLANS } from '../constants/shopify-plans';
import { type BdContactType } from './bd-contact';
import { type CalendarDay } from './calendar-day';

export type RecordFilter = Record<string, unknown>;
export type RecordOrder = Record<string, string>[];

export type ContactSegment = 'all' | 'due' | 'replied' | 'noReply' | 'bounced';

export const CONTACT_SEGMENTS: ContactSegment[] = [
  'all',
  'due',
  'replied',
  'noReply',
  'bounced',
];

export const ANY = 'ANY';
export const HIGH_VALUE_PLANS = 'HIGH_VALUE';
export const NO_OWNER = 'NO_OWNER';
export const NO_DEAL = 'NO_DEAL';
export const HAS_DEAL = 'HAS_DEAL';
const NOT_USING_PREFIX = 'NOT_';

export type ContactListFilters = {
  search: string;
  ownerId: string;
  status: string;
  partnerType: string;
  plan: string;
  app: string;
  deal: string;
};

export const DEFAULT_CONTACT_FILTERS: ContactListFilters = {
  search: '',
  ownerId: ANY,
  status: ANY,
  partnerType: ANY,
  // The merchants this area was built for; every other plan is one click away.
  plan: HIGH_VALUE_PLANS,
  app: ANY,
  deal: ANY,
};

export type ContactSortKey = 'name' | 'lastEmailedAt' | 'nextFollowUpAt';
export type ContactSort = {
  key: ContactSortKey;
  isDescending: boolean;
} | null;

// No record has it, so an empty id list matches nothing instead of everything.
const NO_RECORD_ID = '00000000-0000-0000-0000-000000000000';

export const isInIds = (ids: string[]): RecordFilter => ({
  id: { in: ids.length === 0 ? [NO_RECORD_ID] : ids },
});

export const getNotUsingValue = (appKey: string) =>
  `${NOT_USING_PREFIX}${appKey}`;

// % and _ are wildcards of the search itself.
const contains = (value: string) => ({
  ilike: `%${value.replace(/[\\%_]/g, '\\$&')}%`,
});

const SEARCHED_FIELDS: Record<
  BdContactType,
  (value: string) => RecordFilter[]
> = {
  partner: (value) => [
    { name: contains(value) },
    { contactName: contains(value) },
    { email: { primaryEmail: contains(value) } },
    { website: { primaryLinkUrl: contains(value) } },
  ],
  prospect: (value) => [
    { domain: contains(value) },
    { shopName: contains(value) },
    { email: { primaryEmail: contains(value) } },
    { crispEmail: { primaryEmail: contains(value) } },
  ],
};

export const buildOwnerFilter = (ownerId: string): RecordFilter[] => {
  if (ownerId === ANY) {
    return [];
  }

  return [{ ownerId: ownerId === NO_OWNER ? { is: 'NULL' } : { eq: ownerId } }];
};

const buildPlanFilter = (plan: string): RecordFilter[] => {
  if (plan === ANY) {
    return [];
  }

  return [
    {
      shopifyPlan:
        plan === HIGH_VALUE_PLANS
          ? { in: HIGH_VALUE_SHOPIFY_PLANS }
          : { eq: plan },
    },
  ];
};

const buildAppFilter = (app: string): RecordFilter[] => {
  if (app === ANY) {
    return [];
  }

  if (!app.startsWith(NOT_USING_PREFIX)) {
    return [{ ourApps: { containsAny: [app] } }];
  }

  return [
    {
      or: [
        {
          not: {
            ourApps: { containsAny: [app.slice(NOT_USING_PREFIX.length)] },
          },
        },
        { ourApps: { is: 'NULL' } },
      ],
    },
  ];
};

// The stage columns mirror the open deals, one per app.
const buildDealFilter = (deal: string): RecordFilter[] => {
  if (deal === ANY) {
    return [];
  }

  const isValue = deal === NO_DEAL ? 'NULL' : 'NOT_NULL';
  const conditions = SELLABLE_APPS.map(({ stage }) => ({
    [stage.name]: { is: isValue },
  }));

  return [deal === NO_DEAL ? { and: conditions } : { or: conditions }];
};

export const buildContactFilters = (
  type: BdContactType,
  filters: ContactListFilters,
): RecordFilter[] => {
  const search = filters.search.trim();

  return [
    ...(search === '' ? [] : [{ or: SEARCHED_FIELDS[type](search) }]),
    ...buildOwnerFilter(filters.ownerId),
    ...(type === 'partner'
      ? [
          ...(filters.status === ANY
            ? []
            : [{ status: { eq: filters.status } }]),
          ...(filters.partnerType === ANY
            ? []
            : [{ partnerType: { eq: filters.partnerType } }]),
        ]
      : [
          ...buildPlanFilter(filters.plan),
          ...buildAppFilter(filters.app),
          ...buildDealFilter(filters.deal),
        ]),
  ];
};

export const buildOpenPartnerFilter = (): RecordFilter => ({
  or: [
    { not: { status: { in: PARTNER_CLOSED_STATUSES } } },
    { status: { is: 'NULL' } },
  ],
});

export const buildDueDealFilter = (today: CalendarDay): RecordFilter[] => [
  { nextFollowUpAt: { lte: today } },
  { not: { stage: { in: UPSELL_DEAL_CLOSED_STAGES } } },
];

// A merchant's follow-up lives on its deals, so the caller looks those up.
export const buildSegmentFilter = (
  type: BdContactType,
  segment: ContactSegment,
  { today, dueMerchantIds }: { today: CalendarDay; dueMerchantIds: string[] },
): RecordFilter[] => {
  switch (segment) {
    case 'all':
      return [];
    case 'due':
      return type === 'partner'
        ? [{ nextFollowUpAt: { lte: today } }, buildOpenPartnerFilter()]
        : [isInIds(dueMerchantIds)];
    case 'replied':
      return [{ hasReplied: { eq: true } }];
    case 'noReply':
      return [
        { emailsSent: { gt: 0 } },
        { hasReplied: { eq: false } },
        { hasBounced: { eq: false } },
      ];
    case 'bounced':
      return [{ hasBounced: { eq: true } }];
  }
};

export const buildContactOrder = (
  type: BdContactType,
  sort: ContactSort,
): RecordOrder => {
  const tieBreaker = { id: 'AscNullsLast' };

  if (sort === null) {
    return [
      { lastEmailedAt: 'DescNullsLast' },
      { createdAt: 'DescNullsLast' },
      tieBreaker,
    ];
  }

  const field =
    sort.key === 'name' && type === 'prospect' ? 'domain' : sort.key;

  return [
    { [field]: sort.isDescending ? 'DescNullsLast' : 'AscNullsLast' },
    tieBreaker,
  ];
};
