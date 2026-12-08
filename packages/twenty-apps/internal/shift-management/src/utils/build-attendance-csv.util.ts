import { type AttendanceRowView } from '../types/attendance-shift-row';
import { buildCsv, formatDecimalHours } from './build-csv.util';
import {
  formatMinutesOfDay,
  getIctMinutesOfDay,
  getTodayIct,
} from './shift-time.util';

// Vietnamese whatever language the manager's screen is in, like the timesheet file.
const CSV_HEADER = [
  'Ngày',
  'Ca',
  'CS',
  'Check-in',
  'Check-out',
  'Giờ tính công',
  'Vào muộn (phút)',
  'Trạng thái',
  'Nguồn',
  'Sửa tay',
];

const STATUS_LABELS: Record<string, string> = {
  UPCOMING: 'Sắp tới',
  IN_PROGRESS: 'Đang trực',
  COMPLETED: 'Hoàn thành',
  ABSENT: 'Vắng không báo',
  AUTO_CLOSED: 'Quên check-out',
};

const SOURCE_LABELS: Record<string, string> = {
  CRM: 'CRM',
  MATTERMOST: 'Mattermost',
  MANUAL: 'Thủ công',
};

// ICT wall clock, so the file reads the same wherever the server runs.
const formatIctTimestamp = (timestamp: string | null): string => {
  if (timestamp === null) {
    return '';
  }

  const instant = new Date(timestamp);

  return `${getTodayIct(instant)} ${formatMinutesOfDay(getIctMinutesOfDay(instant))}`;
};

export const buildAttendanceCsv = (rows: AttendanceRowView[]): string =>
  buildCsv([
    CSV_HEADER,
    ...rows.map((row) => [
      row.date,
      row.templateCode ?? row.templateName ?? '',
      row.memberName ?? row.memberId ?? '',
      formatIctTimestamp(row.checkInAt),
      formatIctTimestamp(row.checkOutAt),
      row.workingMinutes === null ? '' : formatDecimalHours(row.workingMinutes),
      row.checkInLateMinutes === null ? '' : String(row.checkInLateMinutes),
      STATUS_LABELS[row.status] ?? row.status,
      SOURCE_LABELS[row.attendanceSource ?? ''] ?? '',
      row.isManuallyEdited ? 'Có' : '',
    ]),
  ]);
