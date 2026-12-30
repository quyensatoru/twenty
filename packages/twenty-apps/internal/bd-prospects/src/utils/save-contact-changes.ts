import { t } from 'twenty-sdk/front-component';

import { type CallStatus } from '../constants/call-options';
import { type OutreachKind } from '../constants/outreach-options';
import { type BdContact, getLeadDeal } from './bd-contact';
import { CONTACT_OBJECTS } from './bd-contact-rows';
import { type CalendarDay } from './calendar-day';
import { type OutreachClient } from './outreach-client';

const NOTE_TITLE_LENGTH = 80;

export type LogDraft =
  | {
      type: 'call';
      text: string;
      nextStep: string;
      status: CallStatus;
      at: string;
    }
  | { type: 'message'; text: string; kind: OutreachKind; at: string }
  | { type: 'note'; text: string };

// `undefined` leaves the follow-up as it is, null clears it.
export type FollowUpChange = CalendarDay | null | undefined;

// Our side did something after their last message, so it is no longer waiting.
const isOurMove = (draft: LogDraft): boolean =>
  draft.type === 'call'
    ? draft.status === 'HELD' || draft.status === 'SCHEDULED'
    : draft.type === 'message' &&
      draft.kind !== 'REPLY' &&
      draft.kind !== 'INBOUND';

const getNoteTitle = (text: string) => {
  const firstLine = text.split('\n')[0].trim();

  return firstLine.length > NOTE_TITLE_LENGTH
    ? `${firstLine.slice(0, NOTE_TITLE_LENGTH - 3)}...`
    : firstLine;
};

const buildFollowUpMutation = (
  contact: BdContact,
  followUp: CalendarDay | null,
): Record<string, unknown> => {
  if (contact.type === 'partner') {
    return {
      updateBdPartner: {
        __args: { id: contact.id, data: { nextFollowUpAt: followUp } },
        id: true,
      },
    };
  }

  const deal = getLeadDeal(contact.deals);

  if (deal === null) {
    throw new Error(t('Add a deal first, the follow-up date is kept on it.'));
  }

  return {
    updateUpsellDeal: {
      __args: { id: deal.id, data: { nextFollowUpAt: followUp } },
      id: true,
    },
  };
};

export const saveFollowUp = (
  client: OutreachClient,
  contact: BdContact,
  followUp: CalendarDay | null,
) => client.mutation(buildFollowUpMutation(contact, followUp));

export const updateContact = (
  client: OutreachClient,
  contact: Pick<BdContact, 'type' | 'id'>,
  data: Record<string, unknown>,
) =>
  client.mutation({
    [CONTACT_OBJECTS[contact.type].updateMutation]: {
      __args: { id: contact.id, data },
      id: true,
    },
  });

export const markAnswered = (
  client: OutreachClient,
  contact: Pick<BdContact, 'type' | 'id'>,
  now: Date,
) => updateContact(client, contact, { answeredAt: now.toISOString() });

export const updateDeal = (
  client: OutreachClient,
  dealId: string,
  data: Record<string, unknown>,
) =>
  client.mutation({
    updateUpsellDeal: { __args: { id: dealId, data }, id: true },
  });

export const updateCall = (
  client: OutreachClient,
  callId: string,
  data: Record<string, unknown>,
) =>
  client.mutation({
    updateBdCall: { __args: { id: callId, data }, id: true },
  });

const buildLogMutation = (
  contact: BdContact,
  draft: LogDraft,
  recordId: string,
  ownerId: string | null,
): Record<string, unknown> => {
  const { foreignKey, noteForeignKey } = CONTACT_OBJECTS[contact.type];
  const text = draft.text.trim();

  if (draft.type === 'call') {
    return {
      createBdCall: {
        __args: {
          data: {
            id: recordId,
            name: contact.name,
            status: draft.status,
            heldAt: draft.at,
            summary: text,
            nextStep: draft.nextStep.trim(),
            [foreignKey]: contact.id,
            ownerId,
          },
        },
        id: true,
      },
    };
  }

  if (draft.type === 'message') {
    return {
      createBdOutreach: {
        __args: {
          data: {
            id: recordId,
            name: text,
            channel: 'LINKEDIN',
            kind: draft.kind,
            sentAt: draft.at,
            [foreignKey]: contact.id,
          },
        },
        id: true,
      },
    };
  }

  return {
    createNote: {
      __args: {
        data: {
          id: recordId,
          title: getNoteTitle(text),
          bodyV2: { markdown: text },
        },
      },
      id: true,
    },
    createNoteTarget: {
      __args: { data: { noteId: recordId, [noteForeignKey]: contact.id } },
      id: true,
    },
  };
};

// One request: GraphQL runs the mutations in order, and a refused log stops
// before the contact is touched.
export const saveLog = ({
  client,
  contact,
  draft,
  followUp,
  recordId,
  ownerId,
  now,
}: {
  client: OutreachClient;
  contact: BdContact;
  draft: LogDraft;
  followUp: FollowUpChange;
  recordId: string;
  ownerId: string | null;
  now: Date;
}) => {
  const { updateMutation } = CONTACT_OBJECTS[contact.type];
  const contactData = {
    ...(isOurMove(draft) ? { answeredAt: now.toISOString() } : {}),
    ...(contact.type === 'partner' && followUp !== undefined
      ? { nextFollowUpAt: followUp }
      : {}),
  };

  return client.mutation({
    ...buildLogMutation(contact, draft, recordId, ownerId),
    ...(Object.keys(contactData).length > 0
      ? {
          [updateMutation]: {
            __args: { id: contact.id, data: contactData },
            id: true,
          },
        }
      : {}),
    ...(contact.type === 'prospect' && followUp !== undefined
      ? buildFollowUpMutation(contact, followUp)
      : {}),
  });
};
