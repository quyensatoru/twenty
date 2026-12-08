import { t } from 'twenty-sdk/front-component';

import {
  type ScheduleItem,
  type ScheduleTableRow,
} from '../../../types/schedule-overview';
import { formatDuration } from '../../utils/format-duration.util';
import { formatDayMonthTime, formatIctTime } from './utils/schedule-view.util';

const readAttendedWindow = (item: ScheduleItem): string | null => {
  const checkIn = formatIctTime(item.checkInAt);
  const checkOut = formatIctTime(item.checkOutAt);

  return checkIn === null || checkOut === null
    ? null
    : `${checkIn}–${checkOut}`;
};

// The status line of a cell, as the design writes it: 'Đúng giờ · 00:00–05:01'.
export const readScheduleItemStatus = (item: ScheduleItem): string => {
  const attended = readAttendedWindow(item);
  const withWindow = (label: string) =>
    attended === null ? label : `${label} · ${attended}`;

  switch (item.state) {
    case 'ON_TIME':
      return withWindow(t('On time'));
    case 'LATE':
      return withWindow(
        t('Late {minutes} min', { minutes: item.lateMinutes ?? 0 }),
      );
    case 'FORGOT_CHECK_OUT':
      return t('Forgot check-out');
    case 'ABSENT':
      return t('No-show');
    case 'ON_DUTY': {
      const checkIn = formatIctTime(item.checkInAt) ?? '';

      return (item.lateMinutes ?? 0) > 0
        ? t('On duty · in {checkIn}, late {minutes} min', {
            checkIn,
            minutes: item.lateMinutes ?? 0,
          })
        : t('On duty · in {checkIn}', { checkIn });
    }
    case 'NOT_CHECKED_IN':
      return t('Not checked in');
    case 'UPCOMING':
      return t('Upcoming');
    case 'NEEDS_COVER':
      return t('Waiting for cover');
    case 'OPEN':
      return t('Empty {startTime}–{endTime} · waiting for a taker', {
        startTime: item.startTime ?? '',
        endTime: item.endTime ?? '',
      });
    case 'EMPTY':
      return item.cancelTrail === null
        ? t('Empty — needs {count} CS', { count: item.missingCount })
        : t('Empty — {name} cancelled {time}', {
            name: item.cancelTrail.memberName ?? '?',
            time: formatDayMonthTime(item.cancelTrail.cancelledAt),
          });
    case 'OPTIONAL':
      return t('Optional');
  }
};

export const readHoursText = (minutes: number): string =>
  formatDuration(minutes);

// 'Đêm (thêm)': '00:00 – 05:00 · chỉ Linh LT1 · 2–4h'
export const readScheduleRowDetail = (row: ScheduleTableRow): string => {
  const parts: string[] = [];

  if (row.startTime !== null && row.endTime !== null) {
    parts.push(`${row.startTime} – ${row.endTime}`);
  }

  if (row.allowedMemberNames.length > 0) {
    parts.push(t('only {names}', { names: row.allowedMemberNames.join(', ') }));
  }

  if (row.minHours !== null && row.maxHours !== null) {
    parts.push(`${row.minHours}–${row.maxHours}h`);
  }

  if (row.headcount > 1) {
    parts.push(t('{count} CS', { count: row.headcount }));
  }

  return parts.join(' · ');
};
