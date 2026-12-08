// What one schedule cell shows of one segment, or of the hours nobody holds.
export type ScheduleItemState =
  | 'ON_TIME'
  | 'LATE'
  | 'FORGOT_CHECK_OUT'
  | 'ABSENT'
  | 'ON_DUTY'
  | 'NOT_CHECKED_IN'
  | 'UPCOMING'
  | 'NEEDS_COVER'
  | 'OPEN'
  | 'EMPTY'
  | 'OPTIONAL';

export type ScheduleCancelTrail = {
  memberName: string | null;
  cancelledAt: string;
};

export type ScheduleItem = {
  key: string;
  state: ScheduleItemState;
  shiftId: string | null;
  memberId: string | null;
  memberName: string | null;
  minutes: number;
  startTime: string | null;
  endTime: string | null;
  // The segment holds only part of the template's window (a takeover piece).
  isPartial: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  lateMinutes: number | null;
  // EMPTY: how many people the slot still needs.
  missingCount: number;
  // EMPTY: the registration cancel that left it empty; managers only.
  cancelTrail: ScheduleCancelTrail | null;
  source: string | null;
};

export type ScheduleCell = {
  date: string;
  items: ScheduleItem[];
};

export type ScheduleTableRow = {
  key: string;
  // Null for the row that gathers OT and rows on retired templates.
  templateId: string | null;
  name: string;
  code: string | null;
  startTime: string | null;
  endTime: string | null;
  headcount: number;
  isRequired: boolean;
  minHours: number | null;
  maxHours: number | null;
  // Managers only; a member never learns who else may take a template.
  allowedMemberNames: string[];
  cells: ScheduleCell[];
};

export type ScheduleTable = {
  dates: string[];
  rows: ScheduleTableRow[];
};

export type ScheduleMonthDay = {
  date: string;
  requiredSlots: number;
  filledSlots: number;
  items: ScheduleItem[];
};

export type ScheduleHoliday = {
  date: string;
  name: string;
  multiplier: number;
};

export type ScheduleOnDutyEntry = {
  shiftId: string;
  memberId: string | null;
  memberName: string | null;
  templateName: string | null;
  startTime: string | null;
  endTime: string | null;
  startsAt: string | null;
  checkInAt: string | null;
  lateMinutes: number | null;
  isCheckedIn: boolean;
};

export type ScheduleIncidents = {
  total: number;
  late: number;
  forgotCheckOut: number;
  absent: number;
};

export type ScheduleRegistrationCard = {
  weekStart: string;
  deadline: string;
  submittedCount: number;
  memberCount: number;
  filledSlots: number;
  requiredSlots: number;
};

export type ScheduleMemberHours = {
  memberId: string;
  memberName: string | null;
  minutes: number;
};

export type ScheduleLateCancel = {
  shiftId: string;
  memberId: string | null;
  memberName: string | null;
  date: string;
  templateName: string | null;
  // The window that was saved, and what is left of it (null when cancelled).
  savedStartTime: string | null;
  savedEndTime: string | null;
  keptEndTime: string | null;
  startsAt: string | null;
  savedAt: string | null;
  cancelledAt: string;
};

export type ScheduleEmptySlot = {
  key: string;
  shiftTemplateId: string;
  date: string;
  templateName: string;
  templateCode: string;
  startTime: string;
  endTime: string;
  missingCount: number;
  // Set when the hours are an open piece of an existing row: assigning it
  // goes through the claim route, not schedule-assign.
  openShiftId: string | null;
  isCancelled: boolean;
};

export type ScheduleMemberOption = {
  memberId: string;
  memberName: string | null;
  role: string;
};

export type ScheduleOtTemplate = {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
};

// GET /cs-shift/schedule. A CS gets the same screen with nothing to act on:
// no banners, no not-submitted list, no OT templates.
export type ScheduleOverview = {
  mode: 'WEEK' | 'MONTH';
  weekStart: string | null;
  month: string | null;
  fromDate: string;
  toDate: string;
  today: string;
  canManage: boolean;
  minWeeklyHours: number;
  holidays: ScheduleHoliday[];
  tables: { weekday: ScheduleTable; weekend: ScheduleTable } | null;
  monthDays: ScheduleMonthDay[] | null;
  coverage: { requiredSlots: number; filledSlots: number };
  onDuty: ScheduleOnDutyEntry[];
  nextShift: ScheduleOnDutyEntry | null;
  incidents: ScheduleIncidents;
  registration: ScheduleRegistrationCard;
  memberHours: ScheduleMemberHours[] | null;
  notSubmitted: ScheduleMemberOption[] | null;
  lateCancels: ScheduleLateCancel[];
  emptySlots: ScheduleEmptySlot[];
  members: ScheduleMemberOption[];
  otTemplates: ScheduleOtTemplate[];
};
