import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ShiftSettings } from '../types/shift-settings';
import { buildCrispResponseWaitName } from './build-record-names.util';
import {
  parseReviewEmail,
  parseReviewRemovalEmail,
} from './parse-review-email.util';
import { minutesBetween } from './shift-instant.util';

export type WaitLevel = 'PENDING' | 'OK' | 'SLOW' | 'VERY_SLOW';
export type WaitEndedBy = 'REPLY' | 'CLOSED';

export type WaitMessage = {
  sender: string | null;
  messageType: string | null;
  text: string | null;
  content: unknown;
  isAutomated: boolean | null;
  sentAt: string | null;
};

export type ActiveShift = { id: string; memberId: string };

export type WaitConversation = {
  crispConversationId: string;
  sessionId: string | null;
  websiteId: string | null;
  appName: string | null;
  shopDomain: string | null;
};

// The conversation's wait still open (or ended inside the messages given), so
// the replay continues it instead of opening a second one.
export type OpenWait = { id: string; customerMessageAt: string };

export type WaitDraft = WaitConversation & {
  // The stored row this draft rewrites; null for a new wait.
  id: string | null;
  name: string;
  customerMessageAt: string;
  endedAt: string | null;
  endedBy: WaitEndedBy | null;
  waitMinutes: number | null;
  level: WaitLevel;
  memberIds: string[];
  shiftIds: string[];
  isOutsideShift: boolean;
};

export type ShiftForAttribution = {
  id: string;
  memberId: string | null;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
};

const MILLISECONDS_PER_MINUTE = 60_000;
const NON_ATTRIBUTED_STATUSES = ['CANCELLED', 'OPEN', 'UNFILLED'];
const RESOLVED_EVENT = 'state:resolved';
// BC Workspace's confirm picker is automation, not an answer (customer-support
// keeps the chat waiting on it too).
const BC_CONFIRM_PICKER_PREFIX = 'bc-confirm:';

// A legacy row has no instants and never matches.
export const findActiveShiftsAt = (
  shifts: ShiftForAttribution[],
  instant: string,
): ActiveShift[] => {
  const at = Date.parse(instant);

  return shifts.flatMap((shift) =>
    shift.memberId !== null &&
    !NON_ATTRIBUTED_STATUSES.includes(shift.status) &&
    shift.startsAt !== null &&
    shift.endsAt !== null &&
    Date.parse(shift.startsAt) <= at &&
    at < Date.parse(shift.endsAt)
      ? [{ id: shift.id, memberId: shift.memberId }]
      : [],
  );
};

// Spec 7: "quá 5 phút" / "quá 20 phút" on the exact elapsed time, so 5:01 is
// slow even though the stored whole minutes read 5.
export const readWaitLevel = (
  elapsedMilliseconds: number,
  settings: Pick<ShiftSettings, 'slowReplyMinutes' | 'verySlowReplyMinutes'>,
): WaitLevel => {
  if (
    elapsedMilliseconds >
    settings.verySlowReplyMinutes * MILLISECONDS_PER_MINUTE
  ) {
    return 'VERY_SLOW';
  }

  return elapsedMilliseconds >
    settings.slowReplyMinutes * MILLISECONDS_PER_MINUTE
    ? 'SLOW'
    : 'OK';
};

const normalizeName = (name: string): string =>
  name.trim().toLocaleLowerCase('vi');

const readContentField = (content: unknown, key: string): unknown =>
  typeof content === 'object' && content !== null
    ? (content as Record<string, unknown>)[key]
    : undefined;

const isResolvedEvent = (message: WaitMessage): boolean =>
  message.sender === 'OPERATOR' &&
  message.messageType === 'event' &&
  (message.text === RESOLVED_EVENT ||
    readContentField(message.content, 'namespace') === RESOLVED_EVENT);

const isReply = (message: WaitMessage): boolean =>
  message.sender === 'OPERATOR' &&
  message.messageType !== 'note' &&
  message.messageType !== 'event' &&
  message.isAutomated !== true &&
  !(
    message.messageType === 'picker' &&
    String(readContentField(message.content, 'id') ?? '').startsWith(
      BC_CONFIRM_PICKER_PREFIX,
    )
  );

const isCustomerMessage = (message: WaitMessage): boolean =>
  message.sender === 'USER' &&
  message.messageType !== 'note' &&
  message.messageType !== 'event' &&
  parseReviewEmail(message.text) === null &&
  parseReviewRemovalEmail(message.text) === null;

const readEndedBy = (message: WaitMessage): WaitEndedBy | null => {
  if (isResolvedEvent(message)) {
    return 'CLOSED';
  }

  return isReply(message) ? 'REPLY' : null;
};

// The first message at or after `customerMessageAt` that ends a wait, by the
// same rules as the replay. Lets the minute tick see a reply the 5-minute sync
// has not stored on the wait yet.
export const findWaitEnd = (
  messages: WaitMessage[],
  customerMessageAt: string,
): { sentAt: string; endedBy: WaitEndedBy } | null => {
  const openedAt = Date.parse(customerMessageAt);
  const ends = messages
    .filter(
      (message): message is WaitMessage & { sentAt: string } =>
        message.sentAt !== null && Date.parse(message.sentAt) >= openedAt,
    )
    .sort((left, right) => Date.parse(left.sentAt) - Date.parse(right.sentAt))
    .flatMap((message) => {
      const endedBy = readEndedBy(message);

      return endedBy === null ? [] : [{ sentAt: message.sentAt, endedBy }];
    });

  return ends[0] ?? null;
};

const attribute = ({
  shifts,
  members,
  assignedOperatorName,
}: {
  shifts: ActiveShift[];
  members: Pick<ShiftMemberRow, 'memberId' | 'crispName'>[];
  assignedOperatorName: string | null;
}): ActiveShift[] => {
  const memberIds = new Set(shifts.map((shift) => shift.memberId));

  if (memberIds.size <= 1 || assignedOperatorName === null) {
    return shifts;
  }

  const assignedName = normalizeName(assignedOperatorName);
  const assignedMemberIds = new Set(
    members.flatMap((member) =>
      member.memberId !== null &&
      member.crispName !== null &&
      normalizeName(member.crispName) === assignedName
        ? [member.memberId]
        : [],
    ),
  );
  const assignedShifts = shifts.filter((shift) =>
    assignedMemberIds.has(shift.memberId),
  );

  return assignedShifts.length > 0 ? assignedShifts : shifts;
};

// Replays one conversation's messages in time order. A wait opens on the first
// customer message while none is open and ends on the first human operator
// answer (REPLY) or on the conversation being resolved (CLOSED). Either way the
// level is the time the customer waited: resolving without a reply is no answer.
// It belongs to whoever was on shift when the customer wrote, whoever answers.
export const computeResponseWaits = ({
  conversation,
  messages,
  openWait,
  shiftsAt,
  members,
  assignedOperatorName,
  settings,
}: {
  conversation: WaitConversation;
  messages: WaitMessage[];
  openWait: OpenWait | null;
  shiftsAt: (instant: string) => ActiveShift[];
  members: Pick<ShiftMemberRow, 'memberId' | 'crispName'>[];
  assignedOperatorName: string | null;
  settings: Pick<ShiftSettings, 'slowReplyMinutes' | 'verySlowReplyMinutes'>;
}): { upserts: WaitDraft[] } => {
  const upserts: WaitDraft[] = [];
  let current: WaitDraft | null = null;

  const open = (id: string | null, customerMessageAt: string): WaitDraft => {
    const owners = attribute({
      shifts: shiftsAt(customerMessageAt),
      members,
      assignedOperatorName,
    });

    return {
      ...conversation,
      id,
      name: buildCrispResponseWaitName({ ...conversation, customerMessageAt }),
      customerMessageAt,
      endedAt: null,
      endedBy: null,
      waitMinutes: null,
      level: 'PENDING',
      memberIds: [...new Set(owners.map((shift) => shift.memberId))],
      shiftIds: owners.map((shift) => shift.id),
      isOutsideShift: owners.length === 0,
    };
  };

  if (openWait !== null) {
    current = open(openWait.id, openWait.customerMessageAt);
  }

  const startsAt =
    openWait === null ? null : Date.parse(openWait.customerMessageAt);
  const ordered = messages
    .filter(
      (message): message is WaitMessage & { sentAt: string } =>
        message.sentAt !== null &&
        (startsAt === null || Date.parse(message.sentAt) >= startsAt),
    )
    .sort((left, right) => Date.parse(left.sentAt) - Date.parse(right.sentAt));

  for (const message of ordered) {
    if (current === null) {
      if (isCustomerMessage(message)) {
        current = open(null, message.sentAt);
      }

      continue;
    }

    const endedBy = readEndedBy(message);

    if (endedBy === null) {
      continue;
    }

    const waitMinutes = Math.max(
      0,
      minutesBetween(current.customerMessageAt, message.sentAt),
    );

    upserts.push({
      ...current,
      endedAt: message.sentAt,
      endedBy,
      waitMinutes,
      level: readWaitLevel(
        Date.parse(message.sentAt) - Date.parse(current.customerMessageAt),
        settings,
      ),
    });
    current = null;
  }

  if (current !== null) {
    upserts.push(current);
  }

  return { upserts };
};

type LevelledWait = {
  level: string;
  endedAt: string | null;
  customerMessageAt: string | null;
};

// A wait nobody answered or resolved stays PENDING in storage; reports count
// it at the level its age reached by `now`, since its alert already fired.
export const readWaitLevelByNow = <TWait extends LevelledWait>(
  wait: TWait,
  now: Date,
  settings: Pick<ShiftSettings, 'slowReplyMinutes' | 'verySlowReplyMinutes'>,
): TWait => {
  if (
    wait.level !== 'PENDING' ||
    wait.endedAt !== null ||
    wait.customerMessageAt === null
  ) {
    return wait;
  }

  const level = readWaitLevel(
    now.getTime() - Date.parse(wait.customerMessageAt),
    settings,
  );

  return level === 'OK' ? wait : { ...wait, level };
};
