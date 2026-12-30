// Deliberately loose: the point is to catch a mistyped cell, not to decide
// what an address may contain. Split on a single @ and check both sides are
// non-empty with a dot in the domain — no backtracking regex on user input.
export const isPlausibleEmail = (value: string): boolean => {
  const parts = value.split('@');

  return (
    parts.length === 2 &&
    parts[0].length > 0 &&
    parts[1].includes('.') &&
    !parts[1].startsWith('.') &&
    !parts[1].endsWith('.') &&
    !value.includes(' ')
  );
};
