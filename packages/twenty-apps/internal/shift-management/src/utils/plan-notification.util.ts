import { type ShiftMemberRow } from '../types/shift-member-row';
import { ROLES_BY_ACCESS_LEVEL } from './resolve-shift-role.util';

export type NotificationRecipients = 'MANAGERS' | string[];

// `dedupeKey` is the key as stored: `<dedupeKey>:<recipientMemberId>` for a
// member and `<dedupeKey>:ctv` for the group post.
export type NotificationDraft = {
  recipientMemberId: string | null;
  dedupeKey: string;
};

const CTV_DEDUPE_KEY_SUFFIX = 'ctv';

const MANAGER_ROLES: readonly string[] = ROLES_BY_ACCESS_LEVEL.MANAGE;

const resolveRecipientMemberIds = (
  recipients: NotificationRecipients,
  members: Pick<ShiftMemberRow, 'memberId' | 'memberRole' | 'isActive'>[],
): string[] => {
  if (recipients === 'MANAGERS') {
    return members.flatMap((member) =>
      member.isActive &&
      MANAGER_ROLES.includes(member.memberRole) &&
      member.memberId !== null
        ? [member.memberId]
        : [],
    );
  }

  const activeMemberIds = new Set<string>();
  const knownMemberIds = new Set<string>();

  for (const member of members) {
    if (member.memberId === null) {
      continue;
    }

    knownMemberIds.add(member.memberId);

    if (member.isActive) {
      activeMemberIds.add(member.memberId);
    }
  }

  // A workspace admin has no row and is still notified; a member whose rows
  // are all inactive has left.
  return recipients.filter(
    (memberId) =>
      activeMemberIds.has(memberId) || !knownMemberIds.has(memberId),
  );
};

// Which bell rows a send still has to write. The actor never hears about their
// own action, and a stored key means that row was already sent, so a cron tick
// that runs twice plans nothing the second time.
export const planNotification = ({
  recipients,
  includeCtvGroup,
  actorMemberId,
  excludedMemberIds = [],
  members,
  dedupeKey,
  existingKeys,
}: {
  recipients: NotificationRecipients;
  includeCtvGroup: boolean;
  actorMemberId: string | null;
  excludedMemberIds?: readonly string[];
  members: Pick<ShiftMemberRow, 'memberId' | 'memberRole' | 'isActive'>[];
  dedupeKey: string;
  existingKeys: readonly string[];
}): { rows: NotificationDraft[] } => {
  if (dedupeKey.length === 0) {
    throw new Error('dedupeKey must not be empty.');
  }

  const storedKeys = new Set(existingKeys);
  const recipientMemberIds = [
    ...new Set(resolveRecipientMemberIds(recipients, members)),
  ].filter(
    (memberId) =>
      memberId !== actorMemberId && !excludedMemberIds.includes(memberId),
  );

  const drafts: NotificationDraft[] = recipientMemberIds.map((memberId) => ({
    recipientMemberId: memberId,
    dedupeKey: `${dedupeKey}:${memberId}`,
  }));

  if (includeCtvGroup) {
    drafts.push({
      recipientMemberId: null,
      dedupeKey: `${dedupeKey}:${CTV_DEDUPE_KEY_SUFFIX}`,
    });
  }

  return { rows: drafts.filter((draft) => !storedKeys.has(draft.dedupeKey)) };
};
