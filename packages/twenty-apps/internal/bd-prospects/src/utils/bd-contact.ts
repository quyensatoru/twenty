import { type CallStatus } from '../constants/call-options';
import { type LeadStatus } from '../constants/lead-options';
import {
  type OutreachChannel,
  type OutreachKind,
} from '../constants/outreach-options';
import {
  PARTNER_CLOSED_STATUSES,
  type PartnerStatus,
} from '../constants/partner-options';
import { UPSELL_DEAL_CLOSED_STAGES } from '../constants/pipeline-stages';
import { type CalendarDay } from './calendar-day';

export type BdContactType = 'partner' | 'prospect';

export type BdMember = { id: string; name: string; userId: string | null };

export type BdDeal = {
  id: string;
  appId: string | null;
  appName: string | null;
  stage: string | null;
  nextFollowUpAt: CalendarDay | null;
  isCloseSuggested: boolean;
};

export type BdLead = {
  id: string;
  app: string | null;
  status: LeadStatus | null;
  holderName: string | null;
  claimedAt: string | null;
  lastContactAt: string | null;
  closeReason: string | null;
};

type BdContactBase = {
  id: string;
  name: string;
  website: string | null;
  email: string | null;
  linkedinUrl: string | null;
  ownerId: string | null;
  ownerName: string | null;
  emailsSent: number;
  lastEmailedAt: string | null;
  hasReplied: boolean;
  lastRepliedAt: string | null;
  hasBounced: boolean;
  answeredAt: string | null;
  importedAt: string | null;
};

export type BdPartner = BdContactBase & {
  type: 'partner';
  contactName: string | null;
  jobTitle: string | null;
  partnerType: string | null;
  status: PartnerStatus | null;
  nextFollowUpAt: CalendarDay | null;
  isRegistered: boolean;
};

export type BdMerchant = BdContactBase & {
  type: 'prospect';
  shopName: string | null;
  shopifyPlan: string | null;
  ourApps: string[];
  otherApps: string[];
  industry: string | null;
  crispChatUrl: string | null;
  crispChatLabel: string | null;
  crispEmail: string | null;
  linkedinCheckedAt: string | null;
  lastSyncedAt: string | null;
  deals: BdDeal[];
  leads: BdLead[];
};

export type BdContact = BdPartner | BdMerchant;

export type OutreachEntry = {
  type: 'message';
  id: string;
  at: string | null;
  channel: OutreachChannel | null;
  kind: OutreachKind | null;
  followUpNumber: number | null;
  subject: string;
};

export type CallEntry = {
  type: 'call';
  id: string;
  at: string | null;
  status: CallStatus | null;
  title: string;
  summary: string;
  nextStep: string;
};

export type NoteEntry = {
  type: 'note';
  id: string;
  at: string | null;
  title: string;
  body: string;
  authorName: string | null;
};

export type ActivityEntry = OutreachEntry | CallEntry | NoteEntry;

export const isDealOpen = ({ stage }: Pick<BdDeal, 'stage'>) =>
  stage === null || !UPSELL_DEAL_CLOSED_STAGES.includes(stage);

// The deal a merchant's follow-up belongs to: the one due first, else the
// first one still open.
export const getLeadDeal = (deals: BdDeal[]): BdDeal | null =>
  deals.filter(isDealOpen).sort((first, second) => {
    if (first.nextFollowUpAt === second.nextFollowUpAt) {
      return 0;
    }

    if (first.nextFollowUpAt === null) {
      return 1;
    }

    return second.nextFollowUpAt === null ||
      first.nextFollowUpAt < second.nextFollowUpAt
      ? -1
      : 1;
  })[0] ?? null;

export const getFollowUpDay = (contact: BdContact): CalendarDay | null =>
  contact.type === 'partner'
    ? contact.nextFollowUpAt
    : (getLeadDeal(contact.deals)?.nextFollowUpAt ?? null);

export const isContactClosed = (contact: BdContact): boolean =>
  contact.type === 'partner'
    ? contact.status !== null &&
      PARTNER_CLOSED_STATUSES.includes(contact.status)
    : contact.deals.length > 0 && !contact.deals.some(isDealOpen);

const toTime = (value: string | null) =>
  value === null ? Number.NEGATIVE_INFINITY : Date.parse(value);

// A "no" needs no answer, whoever wrote last.
const isContactLost = (contact: BdContact): boolean =>
  contact.type === 'partner'
    ? contact.status === 'NOT_INTERESTED'
    : contact.deals.length > 0 &&
      contact.deals.every(({ stage }) => stage === 'REJECTED');

// Their message is newer than both our last email and the last time someone
// marked it answered by another channel.
const isMessageUnanswered = (
  {
    lastEmailedAt,
    answeredAt,
  }: Pick<BdContactBase, 'lastEmailedAt' | 'answeredAt'>,
  receivedAt: string | null,
): boolean =>
  receivedAt !== null &&
  toTime(receivedAt) > toTime(lastEmailedAt) &&
  toTime(receivedAt) > toTime(answeredAt);

export const isWaitingForAnswer = (
  contact: BdContact,
  receivedAt = contact.lastRepliedAt,
): boolean =>
  !isContactLost(contact) && isMessageUnanswered(contact, receivedAt);

export const getLastContactAt = ({
  lastRepliedAt,
  lastEmailedAt,
}: Pick<BdContactBase, 'lastRepliedAt' | 'lastEmailedAt'>): string | null =>
  toTime(lastRepliedAt) > toTime(lastEmailedAt) ? lastRepliedAt : lastEmailedAt;
