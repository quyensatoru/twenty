import {
  roleMeetsAccessLevel,
  type ShiftRole,
} from './resolve-shift-role.util';
import { getRegistrationWeek, getWeekStart } from './shift-week-window.util';

export type RegistrationRequest =
  | { ok: true; weekStart: string; memberId: string }
  | { ok: false; reason: 'FORBIDDEN' }
  | { ok: false; reason: 'INVALID'; error: string };

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Whose week the call is about. A CS may only name themself and only a week
// that is open for registration; a manager may name anyone and any week.
export const readRegistrationRequest = ({
  weekStart,
  memberId,
  access,
  defaultsToRegistrationWeek,
  now,
}: {
  weekStart: unknown;
  memberId: unknown;
  access: { workspaceMemberId: string; role: ShiftRole };
  defaultsToRegistrationWeek: boolean;
  now: Date;
}): RegistrationRequest => {
  const isManager = roleMeetsAccessLevel(access.role, 'MANAGE');
  const isWeekStartMissing =
    weekStart === undefined || weekStart === null || weekStart === '';

  if (isWeekStartMissing && !defaultsToRegistrationWeek) {
    return { ok: false, reason: 'INVALID', error: 'weekStart is required.' };
  }

  const resolvedWeekStart = isWeekStartMissing
    ? getRegistrationWeek(now)
    : weekStart;

  if (
    typeof resolvedWeekStart !== 'string' ||
    !ISO_DATE_PATTERN.test(resolvedWeekStart) ||
    getWeekStart(resolvedWeekStart) !== resolvedWeekStart
  ) {
    return {
      ok: false,
      reason: 'INVALID',
      error: 'weekStart must be a Monday (YYYY-MM-DD).',
    };
  }

  const resolvedMemberId =
    memberId === undefined || memberId === null || memberId === ''
      ? access.workspaceMemberId
      : memberId;

  if (typeof resolvedMemberId !== 'string') {
    return { ok: false, reason: 'INVALID', error: 'memberId must be text.' };
  }

  if (resolvedMemberId !== access.workspaceMemberId && !isManager) {
    return { ok: false, reason: 'FORBIDDEN' };
  }

  if (!isManager && resolvedWeekStart > getRegistrationWeek(now)) {
    return {
      ok: false,
      reason: 'INVALID',
      error: 'Registration for this week is not open yet.',
    };
  }

  return { ok: true, weekStart: resolvedWeekStart, memberId: resolvedMemberId };
};
