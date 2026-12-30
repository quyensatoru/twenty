import { PARTNER_STATUS_OPTIONS } from '../constants/partner-options';
import { UPSELL_DEAL_STAGE_OPTIONS } from '../constants/pipeline-stages';
import { type BdContactType } from './bd-contact';
import {
  DEAL_SELECTION,
  type DealRow,
  readFullName,
  toBdDeal,
} from './bd-contact-rows';
import { type CalendarDay } from './calendar-day';
import { buildOwnerFilter, type RecordOrder } from './contact-list-query';
import { fetchPages } from './fetch-pages';
import {
  LINKED_CONTACT_SELECTION,
  type LinkedContactRow,
  toLinkedContact,
} from './linked-contact';
import { type OutreachClient } from './outreach-client';

export type PipelineCard = {
  // The record that moves: a deal, or the partner itself.
  id: string;
  contactId: string | null;
  name: string;
  detail: string | null;
  partnerType: string | null;
  followUpDay: CalendarDay | null;
  ownerName: string | null;
};

export type PipelineColumn = {
  stage: string;
  cards: PipelineCard[];
  totalCount: number;
};

export const PIPELINE_STAGES = {
  partner: PARTNER_STATUS_OPTIONS,
  prospect: UPSELL_DEAL_STAGE_OPTIONS,
} as const satisfies Record<BdContactType, unknown>;

type OwnerRow = {
  owner: {
    name: { firstName: string | null; lastName: string | null } | null;
  } | null;
};

type PartnerCardRow = OwnerRow & {
  id: string;
  name: string | null;
  contactName: string | null;
  partnerType: string | null;
  nextFollowUpAt: string | null;
};

const OWNER_SELECTION = {
  owner: { name: { firstName: true, lastName: true } },
};
const ORDER_BY: RecordOrder = [
  { nextFollowUpAt: 'AscNullsLast' },
  { createdAt: 'DescNullsLast' },
  { id: 'AscNullsLast' },
];

const fetchPartnerColumn = async (
  client: OutreachClient,
  stage: string,
  ownerId: string,
  limit: number,
): Promise<PipelineColumn> => {
  const { rows, totalCount } = await fetchPages<PartnerCardRow>(client, {
    plural: 'bdPartners',
    selection: {
      id: true,
      name: true,
      contactName: true,
      partnerType: true,
      nextFollowUpAt: true,
      ...OWNER_SELECTION,
    },
    filters: [{ status: { eq: stage } }, ...buildOwnerFilter(ownerId)],
    orderBy: ORDER_BY,
    limit,
  });

  return {
    stage,
    totalCount,
    cards: rows.map((row) => ({
      id: row.id,
      contactId: row.id,
      name: row.name ?? '',
      detail: row.contactName || null,
      partnerType: row.partnerType,
      followUpDay: row.nextFollowUpAt?.slice(0, 10) ?? null,
      ownerName: readFullName(row.owner?.name) || null,
    })),
  };
};

const fetchDealColumn = async (
  client: OutreachClient,
  stage: string,
  ownerId: string,
  limit: number,
): Promise<PipelineColumn> => {
  const { rows, totalCount } = await fetchPages<
    DealRow & OwnerRow & Pick<LinkedContactRow, 'prospect'> & { name: string }
  >(client, {
    plural: 'upsellDeals',
    selection: {
      ...DEAL_SELECTION,
      name: true,
      prospect: LINKED_CONTACT_SELECTION.prospect,
      ...OWNER_SELECTION,
    },
    filters: [{ stage: { eq: stage } }, ...buildOwnerFilter(ownerId)],
    orderBy: ORDER_BY,
    limit,
  });

  return {
    stage,
    totalCount,
    cards: rows.map((row) => {
      const deal = toBdDeal(row);
      const merchant = toLinkedContact({
        partner: null,
        prospect: row.prospect,
      });

      return {
        id: row.id,
        contactId: merchant?.id ?? null,
        name: merchant?.name || row.name,
        detail: deal.appName,
        partnerType: null,
        followUpDay: deal.nextFollowUpAt,
        ownerName: readFullName(row.owner?.name) || null,
      };
    }),
  };
};

export const fetchPipeline = (
  client: OutreachClient,
  type: BdContactType,
  ownerId: string,
  getLimit: (stage: string) => number,
): Promise<PipelineColumn[]> =>
  Promise.all(
    PIPELINE_STAGES[type].map(({ value }) =>
      (type === 'partner' ? fetchPartnerColumn : fetchDealColumn)(
        client,
        value,
        ownerId,
        getLimit(value),
      ),
    ),
  );

// Shows a dropped card in its new column at once, before the server answers.
export const moveCard = (
  columns: PipelineColumn[],
  cardId: string,
  stage: string,
): PipelineColumn[] => {
  const source = columns.find(({ cards }) =>
    cards.some(({ id }) => id === cardId),
  );
  const card = source?.cards.find(({ id }) => id === cardId);

  if (source === undefined || card === undefined || source.stage === stage) {
    return columns;
  }

  return columns.map((column) => {
    if (column.stage === source.stage) {
      return {
        ...column,
        cards: column.cards.filter(({ id }) => id !== cardId),
        totalCount: column.totalCount - 1,
      };
    }

    return column.stage === stage
      ? {
          ...column,
          cards: [card, ...column.cards],
          totalCount: column.totalCount + 1,
        }
      : column;
  });
};
