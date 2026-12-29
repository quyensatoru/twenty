// Someone who left before the CRM kept bonuses has no workspace member; the
// id carries the name the sheet knew them by.
const FORMER_MEMBER_PREFIX = 'former:';

export const buildFormerMemberId = (name: string): string =>
  `${FORMER_MEMBER_PREFIX}${name}`;

export const readFormerMemberName = (memberId: string): string | null =>
  memberId.startsWith(FORMER_MEMBER_PREFIX)
    ? memberId.slice(FORMER_MEMBER_PREFIX.length)
    : null;
