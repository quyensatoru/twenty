const MILLISECONDS_PER_HOUR = 3_600_000;

// "Huỷ sát giờ": the member gave up saved hours with less than the configured
// notice. A row with no start instant is a legacy one and never counts.
export const isLateCancel = ({
  startsAt,
  now,
  lateCancelHours,
}: {
  startsAt: string | null;
  now: Date;
  lateCancelHours: number;
}): boolean =>
  startsAt !== null &&
  Date.parse(startsAt) - now.getTime() <
    lateCancelHours * MILLISECONDS_PER_HOUR;
