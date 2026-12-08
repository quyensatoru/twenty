import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import { type OpenWait, type WaitDraft } from './compute-response-waits.util';

export type StoredWait = Pick<
  CrispResponseWaitRow,
  | 'id'
  | 'name'
  | 'crispConversationId'
  | 'sessionId'
  | 'websiteId'
  | 'appName'
  | 'shopDomain'
  | 'customerMessageAt'
  | 'endedAt'
  | 'endedBy'
  | 'waitMinutes'
  | 'level'
  | 'memberIds'
  | 'shiftIds'
  | 'isOutsideShift'
  | 'ignoredAt'
>;

// The columns the sync owns. Alert and ignore columns are never rewritten, so a
// replay keeps a manager's decision and an alert already sent.
const COMPUTED_FIELDS = [
  'name',
  'crispConversationId',
  'sessionId',
  'websiteId',
  'appName',
  'shopDomain',
  'customerMessageAt',
  'endedAt',
  'endedBy',
  'waitMinutes',
  'level',
  'memberIds',
  'shiftIds',
  'isOutsideShift',
] as const;

type ComputedField = (typeof COMPUTED_FIELDS)[number];

export type WaitWritePlan = {
  creates: Record<ComputedField, unknown>[];
  updates: { id: string; data: Partial<Record<ComputedField, unknown>> }[];
  deletes: string[];
};

const readTime = (value: string | null): number | null =>
  value === null ? null : Date.parse(value);

const DATE_FIELDS: readonly ComputedField[] = ['customerMessageAt', 'endedAt'];
const LIST_FIELDS: readonly ComputedField[] = ['memberIds', 'shiftIds'];

// The API hands dates back in its own ISO format, and a list stored as null
// reads as empty.
const isSameValue = (
  field: ComputedField,
  stored: unknown,
  computed: unknown,
): boolean => {
  if (DATE_FIELDS.includes(field)) {
    return (
      readTime(typeof stored === 'string' ? stored : null) ===
      readTime(typeof computed === 'string' ? computed : null)
    );
  }

  const normalize = (value: unknown) =>
    LIST_FIELDS.includes(field) ? (value ?? []) : (value ?? null);

  return (
    JSON.stringify(normalize(stored)) === JSON.stringify(normalize(computed))
  );
};

// Where a replay of one conversation starts, given the first new message. The
// wait that was open at that moment (or ended after it) is continued; every
// wait opened from that moment on is recomputed.
export const pickReplayWindow = <TWait extends StoredWait>({
  waits,
  firstNewMessageAt,
}: {
  waits: TWait[];
  firstNewMessageAt: string;
}): { openWait: OpenWait | null; replayFrom: string; existing: TWait[] } => {
  const first = Date.parse(firstNewMessageAt);
  const carry = waits
    .filter((wait) => {
      const openedAt = readTime(wait.customerMessageAt);
      const endedAt = readTime(wait.endedAt);

      return (
        openedAt !== null &&
        openedAt <= first &&
        (endedAt === null || endedAt >= first)
      );
    })
    .sort(
      (left, right) =>
        Date.parse(right.customerMessageAt ?? '') -
        Date.parse(left.customerMessageAt ?? ''),
    )[0];
  const later = waits.filter(
    (wait) =>
      wait !== carry &&
      wait.customerMessageAt !== null &&
      Date.parse(wait.customerMessageAt) >= first,
  );

  if (carry === undefined || carry.customerMessageAt === null) {
    return { openWait: null, replayFrom: firstNewMessageAt, existing: later };
  }

  return {
    openWait: { id: carry.id, customerMessageAt: carry.customerMessageAt },
    replayFrom: carry.customerMessageAt,
    existing: [carry, ...later],
  };
};

// Matches each draft to the stored row it recomputes (by id, else by the
// moment the customer wrote), so a replay over the same messages writes
// nothing new. A stored wait the replay no longer produces is removed, unless
// a manager excluded it.
export const planWaitWrites = ({
  drafts,
  existing,
}: {
  drafts: WaitDraft[];
  existing: StoredWait[];
}): WaitWritePlan => {
  const unclaimed = new Map(existing.map((wait) => [wait.id, wait]));
  const plan: WaitWritePlan = { creates: [], updates: [], deletes: [] };

  for (const draft of drafts) {
    const target =
      (draft.id === null ? undefined : unclaimed.get(draft.id)) ??
      [...unclaimed.values()].find(
        (wait) =>
          readTime(wait.customerMessageAt) ===
          Date.parse(draft.customerMessageAt),
      );
    const values = Object.fromEntries(
      COMPUTED_FIELDS.map((field) => [field, draft[field]]),
    ) as Record<ComputedField, unknown>;

    if (target === undefined) {
      plan.creates.push(values);
      continue;
    }

    unclaimed.delete(target.id);

    const data = Object.fromEntries(
      COMPUTED_FIELDS.flatMap((field) =>
        isSameValue(field, target[field], values[field])
          ? []
          : [[field, values[field]]],
      ),
    );

    if (Object.keys(data).length > 0) {
      plan.updates.push({ id: target.id, data });
    }
  }

  plan.deletes = [...unclaimed.values()]
    .filter((wait) => wait.ignoredAt === null)
    .map((wait) => wait.id);

  return plan;
};
