// A rejection from the attendance deciders is an English template plus values.
// The front translates it with the same catalog; the `!shift` reply is built
// on the server, so it does the substitution here. The catalog also holds
// nested metadata labels, so only a string entry counts as a translation.
export const renderCatalogMessage = (
  catalog: Record<string, unknown>,
  {
    message,
    values = {},
  }: { message: string; values?: Record<string, string | number> },
): string => {
  const translated = catalog[message];

  return (
    typeof translated === 'string' && translated.length > 0
      ? translated
      : message
  ).replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    values[name] === undefined ? placeholder : String(values[name]),
  );
};
