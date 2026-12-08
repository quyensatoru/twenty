type HistoryLog = {
  id: string;
  createdAt: string;
  action: string;
  entity: string | null;
  actorMemberId: string | null;
};

// A request decision logs both the shift it changed and the request, in the
// same call. Both share one line of text, so it is shown once.
const SAME_DECISION_WINDOW_MILLISECONDS = 60_000;

// The shift's own log and its requests' logs in time order, each request
// decision once: a shift log is dropped when a request log of the same action
// and actor, not yet paired, lies within the window.
export const mergeAttendanceHistory = <TLog extends HistoryLog>(
  logs: TLog[],
): TLog[] => {
  const sorted = [...logs].sort(
    (left, right) =>
      Date.parse(left.createdAt) - Date.parse(right.createdAt) ||
      left.id.localeCompare(right.id),
  );
  const paired = new Set<string>();

  return sorted.filter((log) => {
    if (log.entity !== 'shift' || !log.action.startsWith('REQUEST_')) {
      return true;
    }

    const twin = sorted.find(
      (other) =>
        other.entity === 'shiftRequest' &&
        !paired.has(other.id) &&
        other.action === log.action &&
        other.actorMemberId === log.actorMemberId &&
        Math.abs(Date.parse(other.createdAt) - Date.parse(log.createdAt)) <=
          SAME_DECISION_WINDOW_MILLISECONDS,
    );

    if (twin === undefined) {
      return true;
    }

    paired.add(twin.id);

    return false;
  });
};
