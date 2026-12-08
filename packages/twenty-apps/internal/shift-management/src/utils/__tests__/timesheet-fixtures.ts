import { type CrispResponseWaitRow } from '../../types/crisp-response-wait-row';
import { type MonthlyTimesheetRow } from '../../types/monthly-timesheet-row';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import { type ShiftRow } from '../../types/shift-row';
import { computeShiftInstants } from '../shift-instant.util';
import { buildShift } from './attendance-fixtures';

export const TIMESHEET_MONTH = '2026-11';
export const TIMESHEET_MEMBER_ID = 'member-1';

// 24/11/2026 is a x2 holiday in the default calendar.
export const HOLIDAY_DATE = '2026-11-24';

const MINUTES_PER_HOUR = 60;

let shiftSequence = 0;

// A completed segment of `hours` whole hours starting 09:00 ICT on `date`.
export const buildWorkedShift = ({
  date = '2026-11-03',
  hours = 5,
  ...overrides
}: Partial<ShiftRow> & { hours?: number } = {}): ShiftRow => {
  const endHour = String(9 + hours).padStart(2, '0');

  shiftSequence += 1;

  return buildShift({
    id: `shift-${shiftSequence}`,
    date,
    startTime: '09:00',
    endTime: `${endHour}:00`,
    ...computeShiftInstants({
      date,
      startTime: '09:00',
      endTime: `${endHour}:00`,
    }),
    memberId: TIMESHEET_MEMBER_ID,
    status: 'COMPLETED',
    workingMinutes: hours * MINUTES_PER_HOUR,
    ...overrides,
  });
};

// A segment of `hours` hours whose member gave it up inside the notice window.
export const buildLateCancelledShift = ({
  date = '2026-11-10',
  hours = 4,
  ...overrides
}: Partial<ShiftRow> & { hours?: number } = {}): ShiftRow =>
  buildWorkedShift({
    date,
    hours,
    status: 'CANCELLED',
    workingMinutes: null,
    isLateCancel: true,
    cancelledAt: '2026-11-09T10:00:00.000Z',
    ...overrides,
  });

export const buildWait = (
  overrides: Partial<CrispResponseWaitRow> = {},
): CrispResponseWaitRow => ({
  id: 'wait-1',
  name: null,
  crispConversationId: 'conversation-1',
  sessionId: 'session-1',
  websiteId: 'website-1',
  appName: 'MIDA',
  shopDomain: 'shop.example.com',
  customerMessageAt: '2026-11-12T07:20:00.000Z',
  endedAt: '2026-11-12T07:31:00.000Z',
  endedBy: 'REPLY',
  waitMinutes: 11,
  level: 'SLOW',
  memberIds: [TIMESHEET_MEMBER_ID],
  shiftIds: ['shift-1'],
  isOutsideShift: false,
  alertSentAt: null,
  ignoredById: null,
  ignoreReason: null,
  ignoredAt: null,
  ...overrides,
});

export const buildTimesheetRow = (
  overrides: Partial<MonthlyTimesheetRow> = {},
): MonthlyTimesheetRow => ({
  id: 'timesheet-1',
  month: '2026-11',
  memberId: 'member-1',
  shiftCount: 0,
  regularMinutes: 0,
  holiday15Minutes: 0,
  holiday2Minutes: 0,
  convertedMinutes: 0,
  lateCount: 0,
  lateMinutes: 0,
  missedPunchCount: 0,
  lateCancelCount: 0,
  lateCancelMinutes: 0,
  slowReplyCount: 0,
  verySlowReplyCount: 0,
  confirmation: 'PENDING',
  disputeNote: null,
  resolutionNote: null,
  lockedAt: null,
  computedAt: null,
  reopenedAt: null,
  ...overrides,
});

export const buildShiftMember = (
  overrides: Partial<ShiftMemberRow> = {},
): ShiftMemberRow => ({
  id: 'shift-member-1',
  memberId: 'member-1',
  memberRole: 'CS',
  crispName: null,
  mattermostUserId: null,
  isActive: true,
  leftAt: null,
  ...overrides,
});
