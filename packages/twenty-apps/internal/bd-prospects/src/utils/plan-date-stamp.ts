// Undefined leaves the record alone, which also stops the write from
// triggering itself again. A date BD typed in is never overwritten.
export const planDateStamp = ({
  isReached,
  stampedAt,
  now,
}: {
  isReached: boolean;
  stampedAt: string | null | undefined;
  now: string;
}): string | null | undefined => {
  if (isReached) {
    return stampedAt ? undefined : now;
  }

  return stampedAt ? null : undefined;
};
