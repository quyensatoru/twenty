import { type AttendanceFilter } from '../utils/filter-attendance-rows.util';
import { type AttendanceRowView } from './attendance-shift-row';
import { type ScheduleOnDutyEntry } from './schedule-overview';

export type AttendanceRecord = AttendanceRowView & { isEditable: boolean };

// A pending "chấm công bù" on a listed row. `reason` is left out for a CS
// looking at someone else's record.
export type AttendancePendingFix = {
  requestId: string;
  shiftId: string;
  requesterId: string | null;
  proposedCheckInAt: string | null;
  proposedCheckOutAt: string | null;
  // What the row would count once approved; null when it cannot be derived.
  proposedWorkingMinutes: number | null;
  reason: string | null;
  createdAt: string;
};

export type AttendanceMemberOption = {
  memberId: string;
  memberName: string | null;
};

export type AttendanceTemplateOption = {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  minHours: number | null;
  maxHours: number | null;
};

// GET /cs-shift/attendance
export type AttendanceOverview = {
  now: string;
  today: string;
  fromDate: string;
  toDate: string;
  filter: AttendanceFilter;
  canManage: boolean;
  lockedMonths: string[];
  counts: Record<AttendanceFilter, number>;
  rows: AttendanceRecord[];
  pendingFixes: AttendancePendingFix[];
  onDuty: ScheduleOnDutyEntry[];
  // Everyone starting in the next slot (the evening has two CS).
  nextShifts: ScheduleOnDutyEntry[];
  members: AttendanceMemberOption[];
  templates: AttendanceTemplateOption[];
  autoCloseAfterMinutes: number;
};

export type AttendanceHistoryEntry = {
  id: string;
  createdAt: string;
  action: string;
  entity: string;
  actorMemberId: string | null;
  actorName: string | null;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
};

// GET /cs-shift/attendance?shiftId=<id>: one record for the drawer.
export type AttendanceDetail = {
  record: AttendanceRecord;
  pendingFix: AttendancePendingFix | null;
  history: AttendanceHistoryEntry[];
  // The latest operator reply that closed a customer wait of this shift.
  lastCrispReplyAt: string | null;
  autoCloseAfterMinutes: number;
};
