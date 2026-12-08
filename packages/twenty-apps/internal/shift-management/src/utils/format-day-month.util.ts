// '2026-12-05' -> '05/12'
export const formatDayMonth = (isoDate: string): string => {
  const [, month, day] = isoDate.split('-');

  return `${day}/${month}`;
};
