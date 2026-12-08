import { type ShiftRow } from '../types/shift-row';
import { isActiveAssignment } from './registration-rows.util';

const MILLISECONDS_PER_HOUR = 3_600_000;
// A gap longer than this (a night with nobody on duty) has no handover.
const HANDOVER_WINDOW_HOURS = 24;

export type HandoverTeamRow = Pick<
  ShiftRow,
  | 'id'
  | 'date'
  | 'memberId'
  | 'status'
  | 'templateName'
  | 'templateCode'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'endsAt'
  | 'checkOutAt'
  | 'handoverNote'
>;

type ScheduledTeamRow = HandoverTeamRow & {
  memberId: string;
  startsAt: string;
  endsAt: string;
};

type HandoverShift = { startsAt: string; endsAt: string };

// The caller's own rows still count when finding the adjacent slot: a
// back-to-back caller's neighbour slot is their own, not an older one.
const listScheduled = (rows: HandoverTeamRow[]): ScheduledTeamRow[] =>
  rows.filter(
    (row): row is ScheduledTeamRow =>
      isActiveAssignment(row) &&
      row.memberId !== null &&
      row.startsAt !== null &&
      row.endsAt !== null,
  );

// The notes left by the slot just before this shift (both people of a
// two-person slot). A slot that left no note shows none, never an older one.
export const findPreviousHandovers = ({
  shift,
  memberId,
  rows,
}: {
  shift: HandoverShift;
  memberId: string;
  rows: HandoverTeamRow[];
}): (ScheduledTeamRow & { checkOutAt: string; handoverNote: string })[] => {
  const startsAt = Date.parse(shift.startsAt);
  const earlier = listScheduled(rows).filter(
    (row) =>
      Date.parse(row.startsAt) < startsAt &&
      Date.parse(row.endsAt) >
        startsAt - HANDOVER_WINDOW_HOURS * MILLISECONDS_PER_HOUR,
  );
  const latestEnd = Math.max(
    ...earlier.map((row) => Date.parse(row.endsAt)),
    Number.NEGATIVE_INFINITY,
  );

  return earlier
    .filter(
      (row) =>
        Date.parse(row.endsAt) === latestEnd && row.memberId !== memberId,
    )
    .flatMap((row) => {
      const note = row.handoverNote?.trim() ?? '';

      return row.checkOutAt === null || note === ''
        ? []
        : [{ ...row, checkOutAt: row.checkOutAt, handoverNote: note }];
    })
    .sort((left, right) => left.checkOutAt.localeCompare(right.checkOutAt));
};

// Who the handover note goes to: the first slot starting at or after the end.
export const findNextTeamRows = ({
  shift,
  memberId,
  rows,
}: {
  shift: HandoverShift;
  memberId: string;
  rows: HandoverTeamRow[];
}): ScheduledTeamRow[] => {
  const endsAt = Date.parse(shift.endsAt);
  const later = listScheduled(rows).filter(
    (row) =>
      Date.parse(row.startsAt) >= endsAt &&
      Date.parse(row.startsAt) <
        endsAt + HANDOVER_WINDOW_HOURS * MILLISECONDS_PER_HOUR,
  );
  const earliestStart = Math.min(
    ...later.map((row) => Date.parse(row.startsAt)),
    Number.POSITIVE_INFINITY,
  );

  return later.filter(
    (row) =>
      Date.parse(row.startsAt) === earliestStart && row.memberId !== memberId,
  );
};
