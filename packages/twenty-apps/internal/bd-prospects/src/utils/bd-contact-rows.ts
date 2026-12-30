import { type CallStatus } from '../constants/call-options';
import { type LeadStatus } from '../constants/lead-options';
import {
  type OutreachChannel,
  type OutreachKind,
} from '../constants/outreach-options';
import { type PartnerStatus } from '../constants/partner-options';
import { type Connection } from './api-types';
import {
  type BdContactType,
  type BdDeal,
  type BdLead,
  type BdMember,
  type BdMerchant,
  type BdPartner,
  type CallEntry,
  type OutreachEntry,
} from './bd-contact';

type FullName = { firstName: string | null; lastName: string | null } | null;
type Links = {
  primaryLinkUrl: string | null;
  primaryLinkLabel?: string | null;
} | null;
type Emails = { primaryEmail: string | null } | null;
type OwnerRow = { id: string; name: FullName } | null;

type ContactRow = {
  id: string;
  email: Emails;
  owner: OwnerRow;
  emailsSent: number | null;
  lastEmailedAt: string | null;
  hasReplied: boolean | null;
  lastRepliedAt: string | null;
  hasBounced: boolean | null;
  answeredAt: string | null;
  importedAt: string | null;
};

export type PartnerRow = ContactRow & {
  name: string | null;
  website: Links;
  contactName: string | null;
  jobTitle: string | null;
  linkedin: Links;
  partnerType: string | null;
  status: PartnerStatus | null;
  nextFollowUpAt: string | null;
  isRegistered: boolean | null;
};

export type DealRow = {
  id: string;
  stage: string | null;
  nextFollowUpAt: string | null;
  suggestedClose: boolean | null;
  targetApp: { id: string; name: string | null } | null;
};

export type LeadRow = {
  id: string;
  app: string | null;
  status: LeadStatus | null;
  holderEmail: string | null;
  owner: { name: FullName } | null;
  claimedAt: string | null;
  lastContactAt: string | null;
  closeReason: string | null;
};

export type MerchantRow = ContactRow & {
  domain: string | null;
  shopName: string | null;
  linkedinPage: Links;
  shopifyPlan: string | null;
  ourApps: string[] | null;
  otherApps: string[] | null;
  industry: string | null;
  crispChat: Links;
  crispEmail: Emails;
  linkedinCheckedAt: string | null;
  lastSyncedAt: string | null;
  upsellDeals: Connection<DealRow> | null;
  leads?: Connection<LeadRow> | null;
};

export type MemberRow = { id: string; name: FullName; userId: string | null };

export type OutreachRow = {
  id: string;
  name: string | null;
  channel: OutreachChannel | null;
  kind: OutreachKind | null;
  followUpNumber: number | null;
  sentAt: string | null;
};

export type CallRow = {
  id: string;
  name: string | null;
  status: CallStatus | null;
  heldAt: string | null;
  summary: string | null;
  nextStep: string | null;
};

const CONTACT_SELECTION = {
  id: true,
  email: { primaryEmail: true },
  owner: { id: true, name: { firstName: true, lastName: true } },
  emailsSent: true,
  lastEmailedAt: true,
  hasReplied: true,
  lastRepliedAt: true,
  hasBounced: true,
  answeredAt: true,
  importedAt: true,
};

export const DEAL_SELECTION = {
  id: true,
  stage: true,
  nextFollowUpAt: true,
  suggestedClose: true,
  targetApp: { id: true, name: true },
};

export const LEAD_SELECTION = {
  id: true,
  app: true,
  status: true,
  holderEmail: true,
  owner: { name: { firstName: true, lastName: true } },
  claimedAt: true,
  lastContactAt: true,
  closeReason: true,
};

export const PARTNER_SELECTION = {
  ...CONTACT_SELECTION,
  name: true,
  website: { primaryLinkUrl: true },
  contactName: true,
  jobTitle: true,
  linkedin: { primaryLinkUrl: true },
  partnerType: true,
  status: true,
  nextFollowUpAt: true,
  isRegistered: true,
};

export const MERCHANT_SELECTION = {
  ...CONTACT_SELECTION,
  domain: true,
  shopName: true,
  linkedinPage: { primaryLinkUrl: true },
  shopifyPlan: true,
  ourApps: true,
  otherApps: true,
  industry: true,
  crispChat: { primaryLinkUrl: true, primaryLinkLabel: true },
  crispEmail: { primaryEmail: true },
  linkedinCheckedAt: true,
  lastSyncedAt: true,
  upsellDeals: { __args: { first: 20 }, edges: { node: DEAL_SELECTION } },
  leads: {
    __args: { first: 20, orderBy: [{ claimedAt: 'DescNullsLast' }] },
    edges: { node: LEAD_SELECTION },
  },
};

export const OUTREACH_ROW_SELECTION = {
  id: true,
  name: true,
  channel: true,
  kind: true,
  followUpNumber: true,
  sentAt: true,
};

export const CALL_ROW_SELECTION = {
  id: true,
  name: true,
  status: true,
  heldAt: true,
  summary: true,
  nextStep: true,
};

export const CONTACT_OBJECTS = {
  partner: {
    singular: 'bdPartner',
    plural: 'bdPartners',
    updateMutation: 'updateBdPartner',
    createMutation: 'createBdPartner',
    foreignKey: 'partnerId',
    noteForeignKey: 'targetBdPartnerId',
    selection: PARTNER_SELECTION,
  },
  prospect: {
    singular: 'prospect',
    plural: 'prospects',
    updateMutation: 'updateProspect',
    createMutation: 'createProspect',
    foreignKey: 'prospectId',
    noteForeignKey: 'targetProspectId',
    selection: MERCHANT_SELECTION,
  },
} as const satisfies Record<BdContactType, unknown>;

const readText = (value: string | null | undefined): string | null =>
  value === null || value === undefined || value.trim() === '' ? null : value;

const readDay = (value: string | null): string | null =>
  readText(value)?.slice(0, 10) ?? null;

export const readFullName = (name: FullName | undefined): string =>
  [name?.firstName, name?.lastName]
    .filter((part) => readText(part) !== null)
    .join(' ');

const toContactBase = (row: ContactRow) => ({
  id: row.id,
  email: readText(row.email?.primaryEmail),
  ownerId: row.owner?.id ?? null,
  ownerName: row.owner === null ? null : readFullName(row.owner?.name) || null,
  emailsSent: row.emailsSent ?? 0,
  lastEmailedAt: row.lastEmailedAt,
  hasReplied: row.hasReplied === true,
  lastRepliedAt: row.lastRepliedAt,
  hasBounced: row.hasBounced === true,
  answeredAt: row.answeredAt,
  importedAt: row.importedAt,
});

export const toBdPartner = (row: PartnerRow): BdPartner => ({
  ...toContactBase(row),
  type: 'partner',
  name:
    readText(row.name) ??
    readText(row.website?.primaryLinkUrl) ??
    readText(row.email?.primaryEmail) ??
    '',
  website: readText(row.website?.primaryLinkUrl),
  contactName: readText(row.contactName),
  jobTitle: readText(row.jobTitle),
  linkedinUrl: readText(row.linkedin?.primaryLinkUrl),
  partnerType: row.partnerType,
  status: row.status,
  nextFollowUpAt: readDay(row.nextFollowUpAt),
  isRegistered: row.isRegistered === true,
});

export const toBdDeal = (row: DealRow): BdDeal => ({
  id: row.id,
  appId: row.targetApp?.id ?? null,
  appName: readText(row.targetApp?.name),
  stage: row.stage,
  nextFollowUpAt: readDay(row.nextFollowUpAt),
  isCloseSuggested: row.suggestedClose === true,
});

export const toBdMerchant = (row: MerchantRow): BdMerchant => ({
  ...toContactBase(row),
  type: 'prospect',
  name: readText(row.shopName) ?? readText(row.domain) ?? '',
  shopName: readText(row.shopName),
  website: readText(row.domain),
  linkedinUrl: readText(row.linkedinPage?.primaryLinkUrl),
  shopifyPlan: row.shopifyPlan,
  ourApps: row.ourApps ?? [],
  otherApps: row.otherApps ?? [],
  industry: readText(row.industry),
  crispChatUrl: readText(row.crispChat?.primaryLinkUrl),
  crispChatLabel: readText(row.crispChat?.primaryLinkLabel),
  crispEmail: readText(row.crispEmail?.primaryEmail),
  linkedinCheckedAt: row.linkedinCheckedAt,
  lastSyncedAt: row.lastSyncedAt,
  deals: (row.upsellDeals?.edges ?? []).map(({ node }) => toBdDeal(node)),
  leads: (row.leads?.edges ?? []).map(({ node }) => toBdLead(node)),
});

export const toBdLead = (row: LeadRow): BdLead => ({
  id: row.id,
  app: readText(row.app),
  status: row.status,
  holderName: readFullName(row.owner?.name) || readText(row.holderEmail),
  claimedAt: row.claimedAt,
  lastContactAt: row.lastContactAt,
  closeReason: readText(row.closeReason),
});

export const toOutreachEntry = (row: OutreachRow): OutreachEntry => ({
  type: 'message',
  id: row.id,
  at: row.sentAt,
  channel: row.channel,
  kind: row.kind,
  followUpNumber: row.followUpNumber,
  subject: row.name ?? '',
});

export const toCallEntry = (row: CallRow): CallEntry => ({
  type: 'call',
  id: row.id,
  at: row.heldAt,
  status: row.status,
  title: row.name ?? '',
  summary: row.summary ?? '',
  nextStep: row.nextStep ?? '',
});

export const toBdMember = (row: MemberRow): BdMember => ({
  id: row.id,
  name: readFullName(row.name),
  userId: row.userId,
});
