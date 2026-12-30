import { type Connection } from './api-types';
import {
  type ActivityEntry,
  type BdContact,
  type BdContactType,
  type BdMember,
} from './bd-contact';
import {
  CALL_ROW_SELECTION,
  type CallRow,
  CONTACT_OBJECTS,
  type MemberRow,
  type MerchantRow,
  OUTREACH_ROW_SELECTION,
  type OutreachRow,
  type PartnerRow,
  toBdMember,
  toBdMerchant,
  toBdPartner,
  toCallEntry,
  toOutreachEntry,
} from './bd-contact-rows';
import { sortActivity } from './contact-activity';
import { type OutreachClient } from './outreach-client';

export const ACTIVITY_PAGE_SIZE = 100;
const MEMBER_PAGE_SIZE = 200;

type NoteTargetRow = {
  id: string;
  note: {
    id: string;
    title: string | null;
    createdAt: string | null;
    bodyV2: { markdown: string | null } | null;
    createdBy: { name: string | null } | null;
  } | null;
};

export const toBdContact = (
  type: BdContactType,
  row: PartnerRow | MerchantRow,
): BdContact =>
  type === 'partner'
    ? toBdPartner(row as PartnerRow)
    : toBdMerchant(row as MerchantRow);

export const fetchBdContact = async (
  client: OutreachClient,
  type: BdContactType,
  id: string,
): Promise<BdContact | null> => {
  const { plural, selection } = CONTACT_OBJECTS[type];
  const result = await client.query<
    Record<string, Connection<PartnerRow | MerchantRow>>
  >({
    [plural]: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: selection },
    },
  });
  const row = result[plural].edges[0]?.node;

  return row === undefined ? null : toBdContact(type, row);
};

// Notes written on a merchant's deals belong to the same conversation.
const buildNoteFilter = (contact: BdContact) => {
  const own = {
    [CONTACT_OBJECTS[contact.type].noteForeignKey]: { eq: contact.id },
  };

  return contact.type === 'prospect' && contact.deals.length > 0
    ? {
        or: [
          own,
          { targetUpsellDealId: { in: contact.deals.map(({ id }) => id) } },
        ],
      }
    : own;
};

const toNoteEntries = (edges: { node: NoteTargetRow }[]): ActivityEntry[] => {
  const noteById = new Map(
    edges.flatMap(({ node }) => (node.note ? [[node.note.id, node.note]] : [])),
  );

  return [...noteById.values()].map((note) => ({
    type: 'note',
    id: note.id,
    at: note.createdAt,
    title: note.title ?? '',
    body: note.bodyV2?.markdown ?? '',
    authorName: note.createdBy?.name || null,
  }));
};

export type ContactActivity = { entries: ActivityEntry[]; isPartial: boolean };

export const fetchContactActivity = async (
  client: OutreachClient,
  contact: BdContact,
): Promise<ContactActivity> => {
  const { foreignKey } = CONTACT_OBJECTS[contact.type];
  const { bdOutreaches, bdCalls, noteTargets } = await client.query<{
    bdOutreaches: Connection<OutreachRow>;
    bdCalls: Connection<CallRow>;
    noteTargets: Connection<NoteTargetRow>;
  }>({
    bdOutreaches: {
      __args: {
        filter: { [foreignKey]: { eq: contact.id } },
        first: ACTIVITY_PAGE_SIZE,
        orderBy: [{ sentAt: 'DescNullsLast' }, { id: 'AscNullsLast' }],
      },
      edges: { node: OUTREACH_ROW_SELECTION },
      pageInfo: { hasNextPage: true },
    },
    bdCalls: {
      __args: {
        filter: { [foreignKey]: { eq: contact.id } },
        first: ACTIVITY_PAGE_SIZE,
        orderBy: [{ heldAt: 'DescNullsLast' }, { id: 'AscNullsLast' }],
      },
      edges: { node: CALL_ROW_SELECTION },
      pageInfo: { hasNextPage: true },
    },
    noteTargets: {
      __args: {
        filter: buildNoteFilter(contact),
        first: ACTIVITY_PAGE_SIZE,
        orderBy: [{ createdAt: 'DescNullsLast' }, { id: 'AscNullsLast' }],
      },
      edges: {
        node: {
          id: true,
          note: {
            id: true,
            title: true,
            createdAt: true,
            bodyV2: { markdown: true },
            createdBy: { name: true },
          },
        },
      },
      pageInfo: { hasNextPage: true },
    },
  });

  return {
    entries: sortActivity([
      ...bdOutreaches.edges.map(({ node }) => toOutreachEntry(node)),
      ...bdCalls.edges.map(({ node }) => toCallEntry(node)),
      ...toNoteEntries(noteTargets.edges),
    ]),
    isPartial: [bdOutreaches, bdCalls, noteTargets].some(
      ({ pageInfo }) => pageInfo.hasNextPage,
    ),
  };
};

export const fetchBdMembers = async (
  client: OutreachClient,
): Promise<BdMember[]> => {
  const { workspaceMembers } = await client.query<{
    workspaceMembers: Connection<MemberRow>;
  }>({
    workspaceMembers: {
      __args: { first: MEMBER_PAGE_SIZE },
      edges: {
        node: {
          id: true,
          name: { firstName: true, lastName: true },
          userId: true,
        },
      },
    },
  });

  return workspaceMembers.edges
    .map(({ node }) => toBdMember(node))
    .sort((first, second) => first.name.localeCompare(second.name));
};
