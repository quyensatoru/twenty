import { type ShiftRow } from '../types/shift-row';
import {
  formatWindow,
  getWindowInstants,
  getWindowMinutes,
  isWindowInside,
  type MinuteWindow,
  readSegmentWindow,
  readWindowInSegment,
  subtractWindows,
  type TimeWindow,
} from './segment-window.util';

// A row a request writes. Pieces never take source FIXED: the week planner
// counts FIXED rows per slot, and the original (cancelled) row already holds
// that slot's count.
export type SegmentDraft = {
  name: string;
  date: string;
  memberId: string | null;
  shiftTemplateId: string | null;
  templateCode: string | null;
  templateName: string | null;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  status: 'UPCOMING' | 'OPEN' | 'UNFILLED';
  source: 'TAKEOVER';
  needsCover: boolean;
  requestId: string | null;
  originShiftId: string;
  rateMultiplier: number | null;
  savedAt: string;
};

export type OpenPiece = TimeWindow & {
  minutes: number;
  // Shorter than takeoverMinHours: nobody can claim it, a manager assigns it.
  isManagerOnly: boolean;
};

export type SplitContainer = Pick<
  ShiftRow,
  | 'id'
  | 'date'
  | 'status'
  | 'shiftTemplateId'
  | 'templateCode'
  | 'templateName'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'originShiftId'
  | 'rateMultiplier'
>;

const MINUTES_PER_HOUR = 60;

// Every piece of one original row points at that row, however often it is
// split again.
export const getRootShiftId = (
  row: Pick<ShiftRow, 'id' | 'originShiftId'>,
): string => row.originShiftId ?? row.id;

const readContainerSpan = (container: SplitContainer) => {
  if (
    container.startTime === null ||
    container.endTime === null ||
    container.startsAt === null
  ) {
    throw new Error('A shift without a scheduled window cannot be split.');
  }

  return {
    span: readSegmentWindow({
      startTime: container.startTime,
      endTime: container.endTime,
    }),
    startsAt: container.startsAt,
  };
};

export const buildSegmentDraft = ({
  container,
  span,
  spanStartsAt,
  window,
  memberId,
  status,
  requestId,
  now,
}: {
  container: SplitContainer;
  span: MinuteWindow;
  spanStartsAt: string;
  window: MinuteWindow;
  memberId: string | null;
  status: SegmentDraft['status'];
  requestId: string | null;
  now: Date;
}): SegmentDraft => ({
  name: `${container.templateCode ?? ''} ${container.date}`.trim(),
  date: container.date,
  memberId,
  shiftTemplateId: container.shiftTemplateId,
  templateCode: container.templateCode,
  templateName: container.templateName,
  ...formatWindow(window),
  ...getWindowInstants({
    segment: span,
    segmentStartsAt: spanStartsAt,
    window,
  }),
  status,
  source: 'TAKEOVER',
  needsCover: memberId === null,
  requestId,
  originShiftId: getRootShiftId(container),
  rateMultiplier: container.rateMultiplier,
  savedAt: now.toISOString(),
});

// Approving cover on a row splits it (AC-16): the row is cancelled through
// the request, the substitute gets a TAKEOVER row for their window, and every
// remaining piece becomes a row nobody holds yet. The cancel leaves the
// cancel stamps and previous* alone, so a registration shrink's history (and
// its late-cancel count) survives the split. `substituteId` null hands the
// whole row to the team.
export const planTakeoverSplit = ({
  original,
  window,
  substituteId,
  requestId,
  openRequestId,
  takeoverMinHours,
  now,
}: {
  original: SplitContainer;
  window: TimeWindow | null;
  substituteId: string | null;
  requestId: string | null;
  openRequestId: string | null;
  takeoverMinHours: number;
  now: Date;
}): {
  cancel: { id: string; data: Record<string, unknown> };
  create: SegmentDraft[];
  openPieces: OpenPiece[];
} => {
  const { span, startsAt } = readContainerSpan(original);
  const takenWindow =
    substituteId === null || window === null
      ? null
      : readWindowInSegment(span, window);

  if (
    substituteId !== null &&
    (takenWindow === null || !isWindowInside(takenWindow, span))
  ) {
    throw new Error('The takeover window is outside the shift.');
  }

  const openStatus = original.status === 'UNFILLED' ? 'UNFILLED' : 'OPEN';
  const remaining = subtractWindows(
    span,
    takenWindow === null ? [] : [takenWindow],
  );
  const drafts = [
    ...(takenWindow === null || substituteId === null
      ? []
      : [
          buildSegmentDraft({
            container: original,
            span,
            spanStartsAt: startsAt,
            window: takenWindow,
            memberId: substituteId,
            status: 'UPCOMING',
            requestId,
            now,
          }),
        ]),
    ...remaining.map((piece) =>
      buildSegmentDraft({
        container: original,
        span,
        spanStartsAt: startsAt,
        window: piece,
        memberId: null,
        status: openStatus,
        requestId: openRequestId,
        now,
      }),
    ),
  ].sort(
    (left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt),
  );

  return {
    cancel: {
      id: original.id,
      data: {
        status: 'CANCELLED',
        cancelledViaRequest: true,
        needsCover: false,
      },
    },
    create: drafts,
    openPieces: remaining.map((piece) => ({
      ...formatWindow(piece),
      minutes: getWindowMinutes(piece),
      isManagerOnly:
        getWindowMinutes(piece) < takeoverMinHours * MINUTES_PER_HOUR,
    })),
  };
};

// A row offered to the team whole, before any split (a new leave, or one a
// substitute declined).
export const buildWholeRowPiece = (
  row: Pick<ShiftRow, 'startTime' | 'endTime'>,
  takeoverMinHours: number,
): OpenPiece => {
  const startTime = row.startTime ?? '00:00';
  const endTime = row.endTime ?? '00:00';
  const minutes = getWindowMinutes(readSegmentWindow({ startTime, endTime }));

  return {
    startTime,
    endTime,
    minutes,
    isManagerOnly: minutes < takeoverMinHours * MINUTES_PER_HOUR,
  };
};
