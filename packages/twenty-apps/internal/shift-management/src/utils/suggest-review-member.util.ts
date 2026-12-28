import { type ShiftMemberRow } from '../types/shift-member-row';

const MIN_NAME_LENGTH = 3;

const escapePattern = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Merchants thank a CS by nickname. Two names in one review suggest nobody:
// a review counts for one CS and only a manager can say which.
export const suggestReviewMember = (
  body: string | null,
  members: Pick<ShiftMemberRow, 'memberId' | 'crispName' | 'isActive'>[],
): string | null => {
  const named = members.filter(({ crispName, isActive }) => {
    const nickname = crispName?.trim().split(/\s+/)[0] ?? '';

    return (
      isActive &&
      nickname.length >= MIN_NAME_LENGTH &&
      new RegExp(`\\b${escapePattern(nickname)}\\b`, 'i').test(body ?? '')
    );
  });

  return named.length === 1 ? named[0].memberId : null;
};
