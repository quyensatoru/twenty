import { type OutreachKind } from '../constants/outreach-options';

export type OutreachEmailDirection = 'OUTGOING' | 'INCOMING' | 'BOUNCE';

export type OutreachEmail = {
  id: string;
  messageId: string;
  threadId: string | null;
  sentAt: string;
  direction: OutreachEmailDirection;
  subject: string;
  contactEmail: string;
};

export type ClassifiedOutreachEmail = OutreachEmail & {
  kind: OutreachKind;
  followUpNumber: number | null;
};

export type OutreachEmailTotals = {
  emailsSent: number;
  lastEmailedAt: string | null;
  hasReplied: boolean;
  lastRepliedAt: string | null;
  hasBounced: boolean;
};

const DIRECTION_BY_KIND: Record<OutreachKind, OutreachEmailDirection> = {
  FIRST_CONTACT: 'OUTGOING',
  FOLLOW_UP: 'OUTGOING',
  OUR_ANSWER: 'OUTGOING',
  REPLY: 'INCOMING',
  INBOUND: 'INCOMING',
  BOUNCE: 'BOUNCE',
};

export const getDirectionOfKind = (kind: OutreachKind) =>
  DIRECTION_BY_KIND[kind];

// Always run over the whole history of one contact: emails can be synced out of
// order, and an older one arriving late renumbers every follow-up after it.
export const classifyOutreachEmails = (
  emails: OutreachEmail[],
): ClassifiedOutreachEmail[] => {
  let sentCount = 0;
  let isConversation = false;

  return [...emails]
    .sort(
      (first, second) =>
        Date.parse(first.sentAt) - Date.parse(second.sentAt) ||
        first.id.localeCompare(second.id),
    )
    .map((email) => {
      if (email.direction === 'BOUNCE') {
        return { ...email, kind: 'BOUNCE', followUpNumber: null };
      }

      if (email.direction === 'INCOMING') {
        isConversation = true;

        return {
          ...email,
          kind: sentCount > 0 ? 'REPLY' : 'INBOUND',
          followUpNumber: null,
        };
      }

      sentCount += 1;

      if (isConversation) {
        return { ...email, kind: 'OUR_ANSWER', followUpNumber: null };
      }

      return sentCount === 1
        ? { ...email, kind: 'FIRST_CONTACT', followUpNumber: null }
        : { ...email, kind: 'FOLLOW_UP', followUpNumber: sentCount - 1 };
    });
};

export const summarizeOutreachEmails = (
  emails: ClassifiedOutreachEmail[],
): OutreachEmailTotals => {
  const sent = emails.filter(({ direction }) => direction === 'OUTGOING');
  const replies = emails.filter(({ kind }) => kind === 'REPLY');

  return {
    emailsSent: sent.length,
    lastEmailedAt: sent[sent.length - 1]?.sentAt ?? null,
    hasReplied: replies.length > 0,
    lastRepliedAt: replies[replies.length - 1]?.sentAt ?? null,
    hasBounced: emails[emails.length - 1]?.kind === 'BOUNCE',
  };
};
