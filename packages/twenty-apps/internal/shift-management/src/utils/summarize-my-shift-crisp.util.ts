import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import {
  type MyShiftConversation,
  type MyShiftCrispSummary,
} from '../types/my-shift-overview';
import { buildCrispConversationUrl } from './build-crisp-conversation-url.util';

export type CrispNoteMark = {
  conversationId: string | null;
  sentAt: string | null;
};

type CrispShift = { id: string; date: string; templateName: string | null };

type WaitingWait = CrispResponseWaitRow & { customerMessageAt: string };

const belongsToShift = (wait: CrispResponseWaitRow, shiftId: string) =>
  wait.ignoredAt === null && (wait.shiftIds ?? []).includes(shiftId);

// A customer still waiting for an answer: no reply, no close, not excluded.
export const isWaitingForReply = (
  wait: CrispResponseWaitRow,
): wait is WaitingWait =>
  wait.level === 'PENDING' &&
  wait.endedAt === null &&
  wait.ignoredAt === null &&
  wait.customerMessageAt !== null;

const byOldest = (
  left: { customerMessageAt: string },
  right: { customerMessageAt: string },
) => Date.parse(left.customerMessageAt) - Date.parse(right.customerMessageAt);

// Spec 7.3, for the waits attributed to this shift.
export const summarizeShiftCrisp = ({
  shift,
  isCurrent,
  waits,
}: {
  shift: CrispShift;
  isCurrent: boolean;
  waits: CrispResponseWaitRow[];
}): MyShiftCrispSummary => {
  const shiftWaits = waits.filter((wait) => belongsToShift(wait, shift.id));

  return {
    shiftId: shift.id,
    date: shift.date,
    templateName: shift.templateName,
    isCurrent,
    customerMessageCount: shiftWaits.length,
    slowCount: shiftWaits.filter((wait) => wait.level === 'SLOW').length,
    verySlowCount: shiftWaits.filter((wait) => wait.level === 'VERY_SLOW')
      .length,
    waiting: shiftWaits
      .filter(isWaitingForReply)
      .sort(byOldest)
      .map((wait) => ({
        id: wait.id,
        shopDomain: wait.shopDomain,
        appName: wait.appName,
        customerMessageAt: wait.customerMessageAt,
        crispUrl: buildCrispConversationUrl(wait),
      })),
  };
};

export type CrispConversationState = {
  status: string | null;
  lastMessageExcerpt: string | null;
};

type CountedWait = CrispResponseWaitRow & { customerMessageAt: string };

const RESOLVED_STATUS = 'RESOLVED';

// The check-out list (spec 5.1): every conversation a customer wrote in during
// this shift that Crisp has not resolved, answered or not, once. It is noted
// when a Crisp note follows the customer's first message of the shift.
export const listOpenConversations = ({
  shiftId,
  waits,
  notes,
  conversationById,
}: {
  shiftId: string;
  waits: CrispResponseWaitRow[];
  notes: CrispNoteMark[];
  conversationById: ReadonlyMap<string, CrispConversationState>;
}): MyShiftConversation[] => {
  const shiftWaits = waits
    .filter((wait) => belongsToShift(wait, shiftId))
    .filter(
      (wait): wait is CountedWait & { crispConversationId: string } =>
        wait.customerMessageAt !== null && wait.crispConversationId !== null,
    )
    .sort(byOldest);
  const firstWaitByConversation = new Map<string, CountedWait>();

  for (const wait of shiftWaits) {
    if (!firstWaitByConversation.has(wait.crispConversationId)) {
      firstWaitByConversation.set(wait.crispConversationId, wait);
    }
  }

  return [...firstWaitByConversation.entries()].flatMap(
    ([conversationId, firstWait]) => {
      const conversation = conversationById.get(conversationId);

      if (
        conversation === undefined ||
        conversation.status === RESOLVED_STATUS
      ) {
        return [];
      }

      return [
        {
          waitId: firstWait.id,
          crispConversationId: conversationId,
          shopDomain: firstWait.shopDomain,
          appName: firstWait.appName,
          excerpt: conversation.lastMessageExcerpt,
          customerMessageAt: firstWait.customerMessageAt,
          isAwaitingReply: shiftWaits.some(
            (wait) =>
              wait.crispConversationId === conversationId &&
              isWaitingForReply(wait),
          ),
          isNoted: notes.some(
            (note) =>
              note.conversationId === conversationId &&
              note.sentAt !== null &&
              Date.parse(note.sentAt) >=
                Date.parse(firstWait.customerMessageAt),
          ),
          crispUrl: buildCrispConversationUrl(firstWait),
        },
      ];
    },
  );
};
