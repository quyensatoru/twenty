import {
  type ActivityEntry,
  type BdContact,
  getFollowUpDay,
  isContactClosed,
  isWaitingForAnswer,
} from './bd-contact';
import {
  type CalendarDay,
  countDaysBetween,
  toCalendarDay,
} from './calendar-day';

export type NextStepKind =
  'ANSWER' | 'FIX_EMAIL' | 'CALL' | 'FOLLOW_UP' | 'PLAN';

export type NextStep = {
  kind: NextStepKind;
  dueDay: CalendarDay | null;
  daysLate: number;
};

const findNextCall = (entries: ActivityEntry[], now: Date) =>
  entries
    .flatMap((entry) =>
      entry.type === 'call' &&
      entry.status === 'SCHEDULED' &&
      entry.at !== null &&
      Date.parse(entry.at) >= now.getTime()
        ? [entry.at]
        : [],
    )
    .sort((first, second) => Date.parse(first) - Date.parse(second))[0];

export const getDaysLate = (day: CalendarDay | null, now: Date): number =>
  day === null ? 0 : Math.max(0, countDaysBetween(day, toCalendarDay(now)));

// The one thing to do next with a contact, or null once it is closed.
export const getNextStep = (
  contact: BdContact,
  entries: ActivityEntry[],
  now: Date,
): NextStep | null => {
  const followUpDay = getFollowUpDay(contact);
  const build = (kind: NextStepKind, dueDay: CalendarDay | null): NextStep => ({
    kind,
    dueDay,
    daysLate: getDaysLate(dueDay, now),
  });

  if (isWaitingForAnswer(contact)) {
    return build('ANSWER', followUpDay);
  }

  if (isContactClosed(contact)) {
    return null;
  }

  if (contact.hasBounced) {
    return build('FIX_EMAIL', followUpDay);
  }

  const nextCallAt = findNextCall(entries, now);

  if (nextCallAt !== undefined) {
    return build('CALL', toCalendarDay(new Date(nextCallAt)));
  }

  return followUpDay === null
    ? build('PLAN', null)
    : build('FOLLOW_UP', followUpDay);
};
