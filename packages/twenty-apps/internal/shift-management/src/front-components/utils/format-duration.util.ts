const MINUTES_PER_HOUR = 60;

// '5h', '4h48', '0h20': the attendance designs write durations this way.
export const formatDuration = (minutes: number): string => {
  const wholeMinutes = Math.round(minutes);
  const hours = Math.floor(wholeMinutes / MINUTES_PER_HOUR);
  const restMinutes = wholeMinutes % MINUTES_PER_HOUR;

  return restMinutes === 0
    ? `${hours}h`
    : `${hours}h${String(restMinutes).padStart(2, '0')}`;
};
