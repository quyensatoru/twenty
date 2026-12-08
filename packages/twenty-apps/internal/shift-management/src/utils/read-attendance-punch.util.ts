// An offset is required: a bare local time would be read in the server's zone.
const TIMESTAMP_WITH_OFFSET_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export type AttendancePunchInput =
  | { ok: true; punch: string | null | undefined }
  | { ok: false; error: string; values: { field: string } };

// undefined keeps the stored punch, null clears it, a string sets it (as UTC).
export const readAttendancePunch = (
  value: unknown,
  field: string,
): AttendancePunchInput => {
  if (value === undefined || value === null) {
    return { ok: true, punch: value };
  }

  if (
    typeof value !== 'string' ||
    !TIMESTAMP_WITH_OFFSET_PATTERN.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    return {
      ok: false,
      error:
        '{field} must be a date and time with a time zone, like 2026-12-08T19:02:00+07:00.',
      values: { field },
    };
  }

  return { ok: true, punch: new Date(value).toISOString() };
};
