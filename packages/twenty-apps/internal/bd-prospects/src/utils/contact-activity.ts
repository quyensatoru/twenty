import {
  type ActivityEntry,
  type CallEntry,
  type OutreachEntry,
} from './bd-contact';

export type ActivityFilter = 'all' | ActivityEntry['type'];

// An entry without a date sorts last: it was logged by hand and left empty.
const byDate = (first: ActivityEntry, second: ActivityEntry) =>
  (first.at === null ? 0 : Date.parse(first.at)) -
    (second.at === null ? 0 : Date.parse(second.at)) ||
  first.id.localeCompare(second.id);

export const sortActivity = (entries: ActivityEntry[]): ActivityEntry[] =>
  [...entries].sort((first, second) => byDate(second, first));

export const filterActivity = (
  entries: ActivityEntry[],
  filter: ActivityFilter,
): ActivityEntry[] =>
  filter === 'all' ? entries : entries.filter(({ type }) => type === filter);

// Oldest first. A call that has not happened yet is the next step, not a past
// one, and a cancelled one says nothing about the relationship.
export const getTrailEntries = (
  entries: ActivityEntry[],
  now: Date,
): (OutreachEntry | CallEntry)[] =>
  entries
    .filter(
      (entry): entry is OutreachEntry | CallEntry =>
        entry.at !== null &&
        (entry.type === 'message' ||
          (entry.type === 'call' &&
            entry.status !== 'CANCELLED' &&
            !(
              entry.status === 'SCHEDULED' &&
              Date.parse(entry.at) >= now.getTime()
            ))),
    )
    .sort(byDate);
