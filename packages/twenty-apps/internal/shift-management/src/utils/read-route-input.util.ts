// Only the listed columns can be written through a route; anything else in the
// body is dropped rather than passed on to the API.
export const pickDefinedKeys = (
  body: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> =>
  Object.fromEntries(
    keys.flatMap((key) => (body[key] === undefined ? [] : [[key, body[key]]])),
  );

// No id means create. A present id that is not usable text is an error, not a
// silent create, so a malformed edit can never add a duplicate row.
export const readOptionalRecordId = (
  value: unknown,
): { ok: true; id: string | null } | { ok: false } => {
  if (value === undefined || value === null) {
    return { ok: true, id: null };
  }

  return typeof value === 'string' && value.trim().length > 0
    ? { ok: true, id: value }
    : { ok: false };
};
