import { type OpenSegmentView } from '../../../../types/open-segments-overview';
import { type RequestView } from '../../../../types/requests-overview';
import {
  formatWindow,
  getWindowInstants,
  readSegmentWindow,
  readWindowInSegment,
  subtractWindows,
  type TimeWindow,
} from '../../../../utils/segment-window.util';

const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_HOUR = 3_600_000;
const UNDECIDED_REQUEST_STATUSES = ['PENDING', 'OPEN_FOR_COVER'];

export const isUndecidedRequest = (status: string): boolean =>
  UNDECIDED_REQUEST_STATUSES.includes(status);

export type ClaimWindow = TimeWindow & {
  key: string;
  minutes: number;
  isWholeSegment: boolean;
};

type ClaimableSegment = Pick<
  OpenSegmentView,
  'startTime' | 'endTime' | 'startsAt' | 'freePieces'
>;

// What "Nhận thay" can offer: whole hours counted from the segment start (the
// claim route's rule), at least takeoverMinHours, inside one free piece the
// caller may take, not started yet. Longest first, then earliest.
export const listClaimWindows = ({
  segment,
  takeoverMinHours,
  nowMilliseconds,
}: {
  segment: ClaimableSegment;
  takeoverMinHours: number;
  nowMilliseconds: number;
}): ClaimWindow[] => {
  const segmentWindow = readSegmentWindow(segment);
  const minimumMinutes = Math.max(takeoverMinHours, 1) * MINUTES_PER_HOUR;
  const windows: { window: ClaimWindow; start: number }[] = [];

  for (const piece of segment.freePieces) {
    const pieceWindow = piece.canClaim
      ? readWindowInSegment(segmentWindow, piece)
      : null;

    if (pieceWindow === null) {
      continue;
    }

    const offset = (pieceWindow.start - segmentWindow.start) % MINUTES_PER_HOUR;
    const firstStart =
      pieceWindow.start + (offset === 0 ? 0 : MINUTES_PER_HOUR - offset);

    for (
      let start = firstStart;
      start + minimumMinutes <= pieceWindow.end;
      start += MINUTES_PER_HOUR
    ) {
      const { startsAt } = getWindowInstants({
        segment: segmentWindow,
        segmentStartsAt: segment.startsAt,
        window: { start, end: start + minimumMinutes },
      });

      if (Date.parse(startsAt) <= nowMilliseconds) {
        continue;
      }

      for (
        let end = start + minimumMinutes;
        end <= pieceWindow.end;
        end += MINUTES_PER_HOUR
      ) {
        const window = formatWindow({ start, end });

        windows.push({
          start,
          window: {
            ...window,
            key: `${window.startTime}-${window.endTime}`,
            minutes: end - start,
            isWholeSegment:
              start === segmentWindow.start && end === segmentWindow.end,
          },
        });
      }
    }
  }

  return windows
    .sort(
      (left, right) =>
        right.window.minutes - left.window.minutes || left.start - right.start,
    )
    .map(({ window }) => window);
};

export type RemainingPiece = TimeWindow & { minutes: number };

// The free hours still open once `window` is taken, for the hint under the
// picker.
export const readRemainingPieces = (
  segment: Pick<OpenSegmentView, 'startTime' | 'endTime' | 'freePieces'>,
  window: TimeWindow | null,
): RemainingPiece[] => {
  const segmentWindow = readSegmentWindow(segment);
  const chosen =
    window === null ? null : readWindowInSegment(segmentWindow, window);

  return segment.freePieces.flatMap((piece) => {
    const pieceWindow = readWindowInSegment(segmentWindow, piece);

    if (pieceWindow === null) {
      return [];
    }

    return subtractWindows(pieceWindow, chosen === null ? [] : [chosen]).map(
      (rest) => ({ ...formatWindow(rest), minutes: rest.end - rest.start }),
    );
  });
};

export type RequestCard = { request: RequestView; claims: RequestView[] };

// A manager reads a pending takeover on the leave it answers, as the design's
// "Xin nghỉ · có người thay" card; a claim whose leave is not listed stays a
// card of its own.
export const groupRequestCards = (requests: RequestView[]): RequestCard[] => {
  const leaveIds = new Set(
    requests
      .filter((request) => request.requestType === 'LEAVE')
      .map((request) => request.id),
  );
  const isFolded = (request: RequestView) =>
    request.requestType === 'CLAIM' &&
    request.parentRequestId !== null &&
    leaveIds.has(request.parentRequestId) &&
    isUndecidedRequest(request.status);

  return requests
    .filter((request) => !isFolded(request))
    .map((request) => ({
      request,
      claims: requests.filter(
        (claim) => isFolded(claim) && claim.parentRequestId === request.id,
      ),
    }));
};

export const readHoursUntil = (
  instant: string | null,
  nowMilliseconds: number,
): number | null => {
  if (instant === null) {
    return null;
  }

  const milliseconds = Date.parse(instant) - nowMilliseconds;

  return milliseconds <= 0
    ? null
    : Math.floor(milliseconds / MILLISECONDS_PER_HOUR);
};

// When an uncovered leave turns into an empty shift and the manager is told.
export const readCoverDeadline = (
  startsAt: string,
  uncoveredDeadlineHours: number,
): string =>
  new Date(
    Date.parse(startsAt) - uncoveredDeadlineHours * MILLISECONDS_PER_HOUR,
  ).toISOString();

// The cancel route's rule, so the button only shows where it can work: a
// leave until its shift starts (even once covered), anything else while
// pending.
export const canCancelRequest = ({
  request,
  callerId,
  nowMilliseconds,
}: {
  request: Pick<
    RequestView,
    'requestType' | 'status' | 'requesterId' | 'shift'
  >;
  callerId: string;
  nowMilliseconds: number;
}): boolean => {
  if (request.requesterId !== callerId) {
    return false;
  }

  if (request.requestType !== 'LEAVE') {
    return request.status === 'PENDING';
  }

  const startsAt = request.shift?.startsAt ?? null;

  return (
    ['PENDING', 'OPEN_FOR_COVER', 'APPROVED'].includes(request.status) &&
    startsAt !== null &&
    Date.parse(startsAt) > nowMilliseconds
  );
};

export const isAskedToCover = (
  request: Pick<
    RequestView,
    'requestType' | 'status' | 'requesterId' | 'substituteMemberId'
  >,
  callerId: string,
): boolean =>
  request.requestType === 'LEAVE' &&
  request.status === 'PENDING' &&
  request.substituteMemberId === callerId &&
  request.requesterId !== callerId;

// '#tab=requests&request=<id>' names the request; for a manager a notification
// about a shift ('&shift=<id>') lands on the newest request about it. A CS
// gets such links to claim a piece, so the open segment is shown instead.
export const findLinkedRequestId = (
  requests: Pick<RequestView, 'id' | 'shiftId' | 'swapShiftId'>[],
  link: { requestId: string | null; shiftId: string | null },
  canManage = true,
): string | null => {
  if (
    link.requestId !== null &&
    requests.some((request) => request.id === link.requestId)
  ) {
    return link.requestId;
  }

  if (link.shiftId === null || !canManage) {
    return null;
  }

  return (
    requests.find(
      (request) =>
        request.shiftId === link.shiftId ||
        request.swapShiftId === link.shiftId,
    )?.id ?? null
  );
};

// The sandbox cannot scroll to a highlighted card, so it is shown first.
export const pinFirst = <TItem>(
  items: TItem[],
  isPinned: (item: TItem) => boolean,
): TItem[] => [
  ...items.filter(isPinned),
  ...items.filter((item) => !isPinned(item)),
];
