import {
  readFreedSpan,
  readFreedWindow,
  type SegmentRow,
} from './build-open-segments.util';
import { getRootShiftId } from './plan-takeover-split.util';
import {
  formatWindow,
  subtractWindows,
  type TimeWindow,
} from './segment-window.util';

// Seats of one slot (template + day) that its rows already account for. All
// pieces of one original row, held, open or freed by a cancel, are one seat,
// however a takeover or a shrink split it; only the rest is a whole seat free.
export const countSlotSeats = (slotRows: SegmentRow[]): number =>
  new Set(
    slotRows
      .filter(
        (row) =>
          row.status !== 'CANCELLED' || readFreedWindow(row, slotRows) !== null,
      )
      .map(getRootShiftId),
  ).size;

// Seats of each slot (`templateId|date`) that rows of anyone but `memberId`
// account for: held, open, unfilled or freed. Registration may only add a
// seat beyond these; the others are taken through the requests screen.
export const countOtherSeatsBySlot = (
  rows: SegmentRow[],
  memberId: string,
): Record<string, number> => {
  const rowsBySlot = new Map<string, SegmentRow[]>();

  for (const row of rows) {
    if (row.shiftTemplateId === null || row.memberId === memberId) {
      continue;
    }

    const key = `${row.shiftTemplateId}|${row.date}`;

    rowsBySlot.set(key, [...(rowsBySlot.get(key) ?? []), row]);
  }

  return Object.fromEntries(
    [...rowsBySlot.entries()].map(([key, slotRows]) => [
      key,
      countSlotSeats(slotRows),
    ]),
  );
};

export type FreedPiece<TRow extends SegmentRow> = TimeWindow & { row: TRow };

// Hours a registration cancel or shrink gave back that no piece holds again.
export const listFreedPieces = <TRow extends SegmentRow>(
  slotRows: TRow[],
): FreedPiece<TRow>[] =>
  slotRows.flatMap((row) => {
    const span = readFreedSpan(row, slotRows);

    return span === null
      ? []
      : subtractWindows(
          span.window,
          span.taken.map(({ window }) => window),
        ).map((window) => ({ ...formatWindow(window), row }));
  });
