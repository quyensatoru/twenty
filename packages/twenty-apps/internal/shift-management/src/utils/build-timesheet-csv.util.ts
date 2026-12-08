import { type TimesheetValues } from '../types/timesheet-values';
import { buildCsv, formatDecimalHours } from './build-csv.util';
import {
  sumTimesheetValues,
  type TimesheetRowView,
} from './timesheet-rows.util';

// The file goes to the PO and accounting in Vietnamese, whatever language the
// manager's screen is in.
const CSV_HEADER = [
  'CS',
  'Số ca',
  'Giờ thường',
  'Giờ lễ ×1.5',
  'Giờ lễ ×2',
  'Giờ quy đổi',
  'Vào muộn (lần)',
  'Vào muộn (phút)',
  'Quên check-in/out',
  'Huỷ sát giờ (lần)',
  'Huỷ sát giờ (giờ)',
  'Rep chậm',
  'Rep quá chậm',
  'CS xác nhận',
];

const CONFIRMATION_LABELS: Record<string, string> = {
  PENDING: 'Chưa xác nhận',
  CONFIRMED: 'Đã xác nhận',
  DISPUTED: 'Khiếu nại',
};

const buildValueCells = (values: TimesheetValues): string[] => [
  String(values.shiftCount),
  formatDecimalHours(values.regularMinutes),
  formatDecimalHours(values.holiday15Minutes),
  formatDecimalHours(values.holiday2Minutes),
  formatDecimalHours(values.convertedMinutes),
  String(values.lateCount),
  String(values.lateMinutes),
  String(values.missedPunchCount),
  String(values.lateCancelCount),
  formatDecimalHours(values.lateCancelMinutes),
  String(values.slowReplyCount),
  String(values.verySlowReplyCount),
];

// Edge 22: a row nobody answered still exports, as `Chưa xác nhận`. Hours are
// decimal hours; the last line is the total.
export const buildTimesheetCsv = (rows: TimesheetRowView[]): string => {
  const lines = [
    CSV_HEADER,
    ...rows.map((row) => [
      row.memberName ?? row.memberId ?? '',
      ...buildValueCells(row),
      CONFIRMATION_LABELS[row.confirmation] ?? row.confirmation,
    ]),
    ['Tổng', ...buildValueCells(sumTimesheetValues(rows)), ''],
  ];

  return buildCsv(lines);
};
