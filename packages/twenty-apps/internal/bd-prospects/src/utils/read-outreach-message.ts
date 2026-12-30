import { type OutreachEmailDirection } from './classify-outreach-emails';

export type SyncedMessage = {
  id: string;
  subject: string | null;
  receivedAt: string | null;
  messageThreadId: string | null;
  messageParticipants: {
    edges: { node: { role: string | null; handle: string | null } }[];
  } | null;
  messageChannelMessageAssociations: {
    edges: { node: { direction: string | null } }[];
  } | null;
};

export type OutreachMessage = {
  messageId: string;
  threadId: string | null;
  sentAt: string;
  direction: OutreachEmailDirection;
  subject: string;
  // Empty for a bounce: the daemon's address says nothing about the contact.
  contactEmails: string[];
};

// Sent by the server in place of a subject the mailbox owner does not share.
const RESTRICTED_SUBJECT = 'FIELD_RESTRICTED_ADDITIONAL_PERMISSIONS_REQUIRED';
const HIDDEN_SUBJECT_LABEL = '(subject not shared)';
const EMPTY_SUBJECT_LABEL = '(no subject)';

const BOUNCE_SENDER_PATTERN = /^(mailer-daemon|postmaster)@/;
const AUTO_REPLY_SUBJECT_PATTERN =
  /^(auto(matic)?[ -]?(reply|response)|out of (the )?office|ooo\b|tự động trả lời|trả lời tự động|réponse automatique|respuesta automática|automatische antwort)/;

const readSubject = (subject: string | null): string => {
  if (subject === RESTRICTED_SUBJECT) {
    return HIDDEN_SUBJECT_LABEL;
  }

  return subject?.trim() || EMPTY_SUBJECT_LABEL;
};

export const readOutreachMessage = (
  message: SyncedMessage,
): OutreachMessage | null => {
  const participants = (message.messageParticipants?.edges ?? []).map(
    ({ node }) => ({
      role: node.role,
      handle: node.handle?.trim().toLowerCase() ?? '',
    }),
  );
  const getHandles = (role: string) => [
    ...new Set(
      participants
        .filter(
          (participant) => participant.role === role && participant.handle,
        )
        .map(({ handle }) => handle),
    ),
  ];
  const isOutgoing = (
    message.messageChannelMessageAssociations?.edges ?? []
  ).some(({ node }) => node.direction === 'OUTGOING');
  const senders = getHandles('FROM');

  if (message.receivedAt === null) {
    return null;
  }

  const base = {
    messageId: message.id,
    threadId: message.messageThreadId,
    sentAt: message.receivedAt,
    subject: readSubject(message.subject),
  };

  if (isOutgoing) {
    return { ...base, direction: 'OUTGOING', contactEmails: getHandles('TO') };
  }

  if (senders.some((sender) => BOUNCE_SENDER_PATTERN.test(sender))) {
    return { ...base, direction: 'BOUNCE', contactEmails: [] };
  }

  return AUTO_REPLY_SUBJECT_PATTERN.test(base.subject.toLowerCase())
    ? null
    : { ...base, direction: 'INCOMING', contactEmails: senders };
};
