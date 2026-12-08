import { t } from 'twenty-sdk/front-component';

import { type RequestMessage } from '../../../types/request-message';
import {
  type RequestShift,
  type RequestView,
} from '../../../types/requests-overview';
import { type ShiftTagTone } from '../../components/shift-tag';
import { formatPunchTime } from '../attendance/utils/attendance-view.util';
import { readDayHeading } from '../register/register-labels';
import { readHoursText } from '../schedule/schedule-labels';
import { formatDayMonthTime } from '../schedule/utils/schedule-view.util';

export const readRequestTypeLabel = (type: string | null): string => {
  switch (type) {
    case 'LEAVE':
      return t('Leave');
    case 'SWAP':
      return t('Shift swap');
    case 'ATTENDANCE_FIX':
      return t('Attendance fix');
    case 'CLAIM':
      return t('Taking over');
    default:
      return type ?? '—';
  }
};

export const readRequestStatusChip = (
  request: Pick<RequestView, 'status' | 'reviewedAt'>,
): { label: string; tone: ShiftTagTone } => {
  switch (request.status) {
    case 'PENDING':
      return { label: t('Waiting for manager approval'), tone: 'orange' };
    case 'OPEN_FOR_COVER':
      return { label: t('Needs cover'), tone: 'orange' };
    case 'APPROVED':
      return {
        label:
          request.reviewedAt === null
            ? t('Approved')
            : t('Approved {date}', {
                date: formatDayMonthTime(request.reviewedAt).slice(0, 5),
              }),
        tone: 'green',
      };
    case 'REJECTED':
      return { label: t('Refused'), tone: 'red' };
    case 'CANCELLED':
      return { label: t('Cancelled'), tone: 'gray' };
    default:
      return { label: request.status, tone: 'gray' };
  }
};

// 'T6 04/12 · Sáng 09:00–14:00'
export const readShiftLine = (
  shift: Pick<
    RequestShift,
    'date' | 'templateName' | 'templateCode' | 'startTime' | 'endTime'
  > | null,
): string =>
  shift === null
    ? '—'
    : `${readDayHeading(shift.date)} · ${shift.templateName ?? shift.templateCode ?? ''} ${shift.startTime ?? ''}–${shift.endTime ?? ''}`;

export const readWindowText = (
  startTime: string,
  endTime: string,
  minutes: number,
): string => `${startTime}–${endTime} (${readHoursText(minutes)})`;

export const readProposedPunches = (request: RequestView): string => {
  const date = request.shift?.date ?? '';
  const parts = [
    request.proposedCheckInAt === null
      ? null
      : t('in {time}', {
          time: formatPunchTime(request.proposedCheckInAt, date),
        }),
    request.proposedCheckOutAt === null
      ? null
      : t('out {time}', {
          time: formatPunchTime(request.proposedCheckOutAt, date),
        }),
  ].filter((part): part is string => part !== null);

  return parts.length === 0 ? '—' : parts.join(' · ');
};

// One line about the request, as the CS list shows it.
export const readRequestSummary = (request: RequestView): string => {
  switch (request.requestType) {
    case 'CLAIM':
      return t('{shift} · {window} · covering {name}', {
        shift: readShiftLine(request.shift),
        window: `${request.segmentStartTime ?? ''}–${request.segmentEndTime ?? ''}`,
        name: request.holderName ?? '—',
      });
    case 'SWAP':
      return t('{shift} for {otherShift} of {name}', {
        shift: readShiftLine(request.shift),
        otherShift: readShiftLine(request.swapShift),
        name: request.substituteName ?? '—',
      });
    case 'ATTENDANCE_FIX':
      return `${readShiftLine(request.shift)} · ${readProposedPunches(request)}`;
    default:
      return readShiftLine(request.shift);
  }
};

const LEAVE_HOURS_WARNING =
  'Your week drops to {hours}h, under the {minimum}h minimum.';

// The server words a request's warnings to the CS who sent it; a manager reads
// them about that CS, by name.
export const readManagerWarningText = (
  warning: RequestMessage,
  memberName: string | null,
): string =>
  warning.message === LEAVE_HOURS_WARNING
    ? t('The week of {name} drops to {hours}h, under the {minimum}h minimum.', {
        ...warning.values,
        name: memberName ?? '?',
      })
    : t(warning.message, warning.values);
