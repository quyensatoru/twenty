// An unset variable and a blank one both mean "feature off".
export const readApplicationVariable = (name: string): string =>
  process.env[name]?.trim() ?? '';
