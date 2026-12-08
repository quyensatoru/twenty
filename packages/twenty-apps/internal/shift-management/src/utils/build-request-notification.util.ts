import { type PlannedNotification } from '../types/planned-notification';
import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import { formatDayMonth } from './format-day-month.util';
import { type OpenPiece } from './plan-takeover-split.util';
import { type TimeWindow } from './segment-window.util';

// Composed on the server and never passed through t(), so it is Vietnamese.

export type ShiftForNotice = Pick<
  ShiftRow,
  'id' | 'date' | 'templateCode' | 'templateName' | 'startTime' | 'endTime'
>;

type RequestForNotice = Pick<
  ShiftRequestRow,
  'id' | 'requestType' | 'requesterId' | 'reason'
>;

const REQUEST_TYPE_NAMES: Record<string, string> = {
  LEAVE: 'xin nghỉ',
  SWAP: 'đổi ca',
  ATTENDANCE_FIX: 'chấm công bù',
  CLAIM: 'nhận thay',
};

const SOMEONE = 'Một CS';

const readTypeName = (type: string | null): string =>
  REQUEST_TYPE_NAMES[type ?? ''] ?? 'ca';

const readShiftName = (shift: ShiftForNotice): string =>
  shift.templateName ?? shift.templateCode ?? 'ca';

const describeShift = (shift: ShiftForNotice): string =>
  `${readShiftName(shift)} ${shift.startTime ?? ''}–${shift.endTime ?? ''} ngày ${formatDayMonth(shift.date)}`;

const formatWindows = (windows: TimeWindow[]): string =>
  windows.map((window) => `${window.startTime}–${window.endTime}`).join(', ');

const buildRequestLink = (requestId: string): string =>
  `#tab=requests&request=${requestId}`;

// The open-segments list matches this id against a segment's own shift or the
// row it was split from, so a link stays valid after the pieces are written.
const buildCoverLink = (shiftId: string): string =>
  `#tab=requests&shift=${shiftId}`;

export const planRequestCreatedNotice = ({
  request,
  shift,
  requesterName,
  window,
  isAutoApproved,
  hasWarnings,
  actorMemberId,
}: {
  request: RequestForNotice;
  shift: ShiftForNotice;
  requesterName: string | null;
  window: TimeWindow | null;
  isAutoApproved: boolean;
  hasWarnings: boolean;
  actorMemberId: string | null;
}): PlannedNotification => {
  const details = [
    `Ca ${describeShift(shift)}${window === null ? '' : `, khung ${formatWindows([window])}`}.`,
    request.reason === null || request.reason.length === 0
      ? null
      : `Lý do: ${request.reason}.`,
    isAutoApproved ? 'Đã tự duyệt.' : null,
    hasWarnings ? 'Vướng quy tắc, cần xem trước khi duyệt.' : null,
  ];

  return {
    kind: 'REQUEST_CREATED',
    title: `Đơn ${readTypeName(request.requestType)} mới: ${requesterName ?? SOMEONE}`,
    body: details.filter((line) => line !== null).join(' '),
    link: buildRequestLink(request.id),
    recipients: 'MANAGERS',
    includeCtvGroup: false,
    dedupeKey: `request-created:${request.id}`,
    actorMemberId,
  };
};

// A leave on a started shift nobody checked in to takes effect at once as a
// late cancel; the managers find someone for the rest of the shift.
export const planLateLeaveNotice = ({
  request,
  shift,
  requesterName,
  actorMemberId,
}: {
  request: RequestForNotice;
  shift: ShiftForNotice;
  requesterName: string | null;
  actorMemberId: string | null;
}): PlannedNotification => ({
  kind: 'LEAVE_AFTER_START',
  title: `Huỷ sát giờ: ${requesterName ?? SOMEONE} nghỉ ca ${readShiftName(shift)} đã bắt đầu`,
  body: [
    `Ca ${describeShift(shift)} đã bắt đầu mà chưa check-in. Ca được tính là huỷ sát giờ, 0h.`,
    request.reason === null || request.reason.length === 0
      ? null
      : `Lý do: ${request.reason}.`,
  ]
    .filter((line) => line !== null)
    .join(' '),
  link: `#tab=schedule&shift=${shift.id}`,
  recipients: 'MANAGERS',
  includeCtvGroup: false,
  dedupeKey: `late-leave:${request.id}`,
  actorMemberId,
});

export const planRequestDecidedNotice = ({
  request,
  shift,
  isApproved,
  note,
  recipients,
  actorMemberId,
}: {
  request: RequestForNotice;
  shift: ShiftForNotice;
  isApproved: boolean;
  note: string | null;
  recipients: string[];
  actorMemberId: string | null;
}): PlannedNotification => ({
  kind: 'REQUEST_DECIDED',
  title: `Đơn ${readTypeName(request.requestType)} ${isApproved ? 'đã được duyệt' : 'bị từ chối'}`,
  body: `Ca ${describeShift(shift)}.${note === null || note.length === 0 ? '' : ` Ghi chú: ${note}`}`,
  link: buildRequestLink(request.id),
  recipients,
  includeCtvGroup: false,
  dedupeKey: `request-decided:${request.id}`,
  actorMemberId,
});

// AC-16: the team hears about every piece it can still claim; a piece too
// short to claim goes to the managers, who alone can assign it.
export const planCoverNeededNotices = ({
  shift,
  linkShiftId,
  pieces,
  dedupeKey,
  actorMemberId,
}: {
  shift: ShiftForNotice;
  linkShiftId: string;
  pieces: OpenPiece[];
  dedupeKey: string;
  actorMemberId: string | null;
}): PlannedNotification[] => {
  const claimable = pieces.filter((piece) => !piece.isManagerOnly);
  const managerOnly = pieces.filter((piece) => piece.isManagerOnly);
  const heading = `ca ${readShiftName(shift)} ${formatDayMonth(shift.date)}`;
  const notices: PlannedNotification[] = [];

  if (claimable.length > 0) {
    notices.push({
      kind: 'COVER_NEEDED',
      title: `Cần người nhận thay: ${heading}`,
      body: `${formatWindows(claimable)} (${shift.templateCode ?? ''}) đang trống. Ai nhận được, bấm Nhận thay.`,
      link: buildCoverLink(linkShiftId),
      recipients: [],
      includeCtvGroup: true,
      dedupeKey,
      actorMemberId,
    });
  }

  if (managerOnly.length > 0) {
    notices.push({
      kind: 'COVER_MANAGER_ONLY',
      title: `Cần quản lý gán người: ${heading}`,
      body: `${formatWindows(managerOnly)} quá ngắn để CS tự nhận, cần quản lý gán người.`,
      link: buildCoverLink(linkShiftId),
      recipients: 'MANAGERS',
      includeCtvGroup: false,
      dedupeKey: `${dedupeKey}:manager-only`,
      actorMemberId,
    });
  }

  return notices;
};

export const planSubstituteAskedNotice = ({
  leave,
  shift,
  requesterName,
  substituteId,
  window,
}: {
  leave: RequestForNotice;
  shift: ShiftForNotice;
  requesterName: string | null;
  substituteId: string;
  window: TimeWindow;
}): PlannedNotification => ({
  kind: 'SUBSTITUTE_ASKED',
  title: `${requesterName ?? SOMEONE} nhờ bạn làm thay`,
  body: `Ca ${describeShift(shift)}, khung ${formatWindows([window])}. Nếu không làm được, bấm Từ chối trên đơn.`,
  link: buildRequestLink(leave.id),
  recipients: [substituteId],
  includeCtvGroup: false,
  dedupeKey: `substitute-asked:${leave.id}:${substituteId}`,
  actorMemberId: leave.requesterId,
});

export const planSubstituteDeclinedNotice = ({
  leave,
  shift,
  substituteName,
  substituteId,
}: {
  leave: RequestForNotice;
  shift: ShiftForNotice;
  substituteName: string | null;
  substituteId: string;
}): PlannedNotification => ({
  kind: 'SUBSTITUTE_DECLINED',
  title: `${substituteName ?? SOMEONE} không nhận làm thay`,
  body: `Đơn xin nghỉ ca ${describeShift(shift)} chuyển sang Mở cho cả team nhận.`,
  link: buildRequestLink(leave.id),
  recipients: leave.requesterId === null ? [] : [leave.requesterId],
  includeCtvGroup: false,
  dedupeKey: `substitute-declined:${leave.id}:${substituteId}`,
  actorMemberId: substituteId,
});

export const planLeaveCoveredNotice = ({
  leave,
  shift,
  substituteName,
  window,
  claimId,
  actorMemberId,
}: {
  leave: RequestForNotice;
  shift: ShiftForNotice;
  substituteName: string | null;
  window: TimeWindow;
  claimId: string;
  actorMemberId: string | null;
}): PlannedNotification => ({
  kind: 'LEAVE_COVERED',
  title: `Đã có người nhận thay ca ${readShiftName(shift)} ${formatDayMonth(shift.date)}`,
  body: `${substituteName ?? SOMEONE} làm ${formatWindows([window])}.`,
  link: buildRequestLink(leave.id),
  recipients: leave.requesterId === null ? [] : [leave.requesterId],
  includeCtvGroup: false,
  dedupeKey: `leave-covered:${claimId}`,
  actorMemberId,
});

// Edge 14: the hours go back to the requester and whoever had taken them over
// is told; this replaces the cancel notice of a shift (spec 6.3).
export const planLeaveCancelledNotices = ({
  leave,
  shift,
  requesterName,
  substituteIds,
}: {
  leave: RequestForNotice;
  shift: ShiftForNotice;
  requesterName: string | null;
  substituteIds: string[];
}): PlannedNotification[] => {
  const person = requesterName ?? SOMEONE;
  const common = {
    kind: 'LEAVE_CANCELLED',
    title: `${person} huỷ đơn xin nghỉ`,
    link: buildRequestLink(leave.id),
    includeCtvGroup: false,
    actorMemberId: leave.requesterId,
  };

  return [
    ...(substituteIds.length === 0
      ? []
      : [
          {
            ...common,
            body: `Ca ${describeShift(shift)} trả lại cho ${person}; phần bạn nhận thay không còn.`,
            recipients: substituteIds,
            dedupeKey: `leave-cancelled:${leave.id}`,
          },
        ]),
    {
      ...common,
      body: `Ca ${describeShift(shift)} trả lại cho ${person}.`,
      recipients: 'MANAGERS',
      dedupeKey: `leave-cancelled:${leave.id}:managers`,
    },
  ];
};

export const planSwapProposedNotice = ({
  request,
  shift,
  otherShift,
  requesterName,
  otherMemberId,
}: {
  request: RequestForNotice;
  shift: ShiftForNotice;
  otherShift: ShiftForNotice;
  requesterName: string | null;
  otherMemberId: string;
}): PlannedNotification => ({
  kind: 'SWAP_PROPOSED',
  title: `${requesterName ?? SOMEONE} xin đổi ca với bạn`,
  body: `Ca ${describeShift(shift)} đổi lấy ca ${describeShift(otherShift)} của bạn. Quản lý sẽ duyệt.`,
  link: buildRequestLink(request.id),
  recipients: [otherMemberId],
  includeCtvGroup: false,
  dedupeKey: `swap-proposed:${request.id}`,
  actorMemberId: request.requesterId,
});
