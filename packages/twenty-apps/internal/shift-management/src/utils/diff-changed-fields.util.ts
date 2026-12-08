// Compares by JSON, which is enough for the columns routes write (text,
// numbers, booleans, string lists). A field the before side lacks counts as
// changed from null; a field only the before side has is not a write.
export const diffChangedFields = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { oldValue: Record<string, unknown>; newValue: Record<string, unknown> } => {
  const oldValue: Record<string, unknown> = {};
  const newValue: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(after)) {
    if (JSON.stringify(before[key] ?? null) !== JSON.stringify(value ?? null)) {
      oldValue[key] = before[key] ?? null;
      newValue[key] = value;
    }
  }

  return { oldValue, newValue };
};
