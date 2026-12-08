import { t } from 'twenty-sdk/front-component';

import {
  type AttendanceHistoryEntry,
  type AttendanceRecord,
} from '../../../types/attendance-overview';
import { type AttendanceFilter } from '../../../utils/filter-attendance-rows.util';
import { type ShiftTagTone } from '../../components/shift-tag';
import { formatDuration } from '../../utils/format-duration.util';
import { type AttendanceWorkingState } from './utils/attendance-view.util';

export const readAttendanceFilterLabel = (filter: AttendanceFilter): string => {
  switch (filter) {
    case 'ALL':
      return t('All');
    case 'LATE':
      return t('Late check-in');
    case 'MISSED_PUNCH':
      return t('Forgot check-out');
    case 'ABSENT':
      return t('No-show without notice');
    case 'MANUAL':
      return t('Edited by hand');
  }
};

const MILLISECONDS_PER_MINUTE = 60_000;

// Minutes since a started shift's start with no check-in yet; null while it
// has not started. The status stays UPCOMING until the no-show tick runs.
const readMinutesLateWithoutCheckIn = (
  record: Pick<AttendanceRecord, 'startsAt' | 'checkInAt'>,
  nowMilliseconds: number,
): number | null => {
  if (record.startsAt === null || record.checkInAt !== null) {
    return null;
  }

  const minutes = Math.floor(
    (nowMilliseconds - Date.parse(record.startsAt)) / MILLISECONDS_PER_MINUTE,
  );

  return minutes >= 1 ? minutes : null;
};

// MISSED_PUNCH means AUTO_CLOSED only: a missing check-in is a no-show.
export const readAttendanceChip = (
  record: Pick<
    AttendanceRecord,
    'status' | 'checkInLateMinutes' | 'startsAt' | 'checkInAt'
  >,
  hasPendingFix: boolean,
  nowMilliseconds: number = Date.now(),
): { label: string; tone: ShiftTagTone } => {
  const lateMinutes = record.checkInLateMinutes;

  switch (record.status) {
    case 'IN_PROGRESS':
      return lateMinutes === null
        ? { label: t('On duty'), tone: 'blue' }
        : {
            label: t('On duty · late {minutes} min', { minutes: lateMinutes }),
            tone: 'blue',
          };
    case 'COMPLETED':
      return lateMinutes === null
        ? { label: t('On time'), tone: 'green' }
        : {
            label: t('Late {minutes} min', { minutes: lateMinutes }),
            tone: 'orange',
          };
    case 'AUTO_CLOSED':
      return {
        label: hasPendingFix
          ? t('Forgot check-out · attendance fix awaiting approval')
          : t('Forgot check-out'),
        tone: 'red',
      };
    case 'ABSENT':
      return { label: t('No-show'), tone: 'red' };
    case 'UPCOMING': {
      const minutesLate = readMinutesLateWithoutCheckIn(
        record,
        nowMilliseconds,
      );

      return minutesLate === null
        ? { label: t('Upcoming'), tone: 'gray' }
        : {
            label: t('Not checked in · late {minutes} min', {
              minutes: minutesLate,
            }),
            tone: 'orange',
          };
    }
    case 'CANCELLED':
      return { label: t('Cancelled'), tone: 'gray' };
    default:
      return { label: record.status, tone: 'gray' };
  }
};

export const readAttendanceSourceLabel = (
  record: Pick<AttendanceRecord, 'attendanceSource' | 'isManuallyEdited'>,
): string => {
  const source =
    record.attendanceSource === 'MATTERMOST'
      ? 'Mattermost'
      : record.attendanceSource === 'MANUAL'
        ? t('Manual')
        : record.attendanceSource === 'CRM'
          ? 'CRM'
          : '—';

  return record.isManuallyEdited && record.attendanceSource !== 'MANUAL'
    ? t('{source} · edited', { source })
    : source;
};

export const readWorkingText = (state: AttendanceWorkingState): string => {
  switch (state.kind) {
    case 'MINUTES':
      return formatDuration(state.minutes);
    case 'COUNTING':
      return t('counting');
    case 'AWAITING_FIX':
      return t('awaiting approval');
    case 'NONE':
      return '—';
  }
};

export const readHistoryText = (entry: AttendanceHistoryEntry): string => {
  const name = entry.actorName ?? t('The system');

  switch (entry.action) {
    case 'CHECK_IN':
      return t('{name} checked in.', { name });
    case 'CHECK_OUT':
      return t('{name} checked out.', { name });
    case 'AUTO_CLOSE':
      return t('The system closed the shift and marked it Forgot check-out.');
    case 'ATTENDANCE_EDIT':
      return t('{name} corrected the attendance.', { name });
    case 'ATTENDANCE_ADD':
      return t('{name} added a manual record.', { name });
    case 'REQUEST_CREATE':
      return t('{name} sent a request.', { name });
    case 'REQUEST_APPROVE':
      return t('{name} approved the request.', { name });
    case 'REQUEST_REJECT':
      return t('{name} refused the request.', { name });
    case 'REQUEST_CANCEL':
      return t('{name} cancelled the request.', { name });
    case 'REQUEST_DECLINE_SUBSTITUTE':
      return t('{name} declined to cover.', { name });
    case 'REQUEST_ASSIGN':
      return t('{name} assigned the hours to a CS.', { name });
    case 'REQUEST_AUTO_APPROVE':
      return t('{name} took over the hours.', { name });
    case 'SHIFT_REGISTER':
      return t('{name} registered the shift.', { name });
    case 'SHIFT_EXTEND':
      return t('{name} extended the shift.', { name });
    case 'SHIFT_SHRINK':
      return t('{name} shortened the shift.', { name });
    case 'SHIFT_CANCEL':
      return t('{name} dropped the shift.', { name });
    case 'SHIFT_SHRINK_BY_MANAGER':
      return t('{name} shortened the shift for the member.', { name });
    case 'SHIFT_CANCEL_BY_MANAGER':
      return t('{name} removed the member from the shift.', { name });
    case 'SHIFT_ASSIGN':
      return t('{name} assigned the shift.', { name });
    case 'SHIFT_ADD_OT':
      return t('{name} added an OT shift.', { name });
    case 'CANCEL_SEEN':
      return t('{name} saw the cancellation.', { name });
    case 'MARK_ABSENT':
      return t('The system marked the shift Absent.');
    case 'MARK_UNFILLED':
      return t('The system marked the shift Empty.');
    default:
      return `${name} · ${entry.action}`;
  }
};

export const readHistoryTone = (action: string): ShiftTagTone => {
  switch (action) {
    case 'CHECK_IN':
    case 'CHECK_OUT':
    case 'REQUEST_APPROVE':
      return 'green';
    case 'AUTO_CLOSE':
    case 'REQUEST_REJECT':
      return 'red';
    case 'REQUEST_CREATE':
      return 'blue';
    default:
      return 'gray';
  }
};
