const SETTLED_STATUSES = ['CANCELLED', 'COMPLETED'];

// Edge 3 and edge 5 both mean "still ahead and not already settled". A row with
// no startsAt is one of the old rows from before the column existed; they are
// all past.
export const isFutureActiveShift = (
  shift: { status: string; startsAt: string | null },
  now: Date,
): boolean =>
  shift.startsAt !== null &&
  Date.parse(shift.startsAt) >= now.getTime() &&
  !SETTLED_STATUSES.includes(shift.status);
