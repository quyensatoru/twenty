import { type ShiftMemberRow } from '../types/shift-member-row';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { type SpecialDayRow } from '../types/special-day-row';
import { planFixedShifts, type ShiftDraft } from './plan-fixed-shifts.util';
import { addDaysToIsoDate } from './shift-calendar.util';

const LAST_DAY_OFFSET = 6;

export const PLANNED_SHIFT_ID_PREFIX = 'planned|';

const toPlannedRow = (draft: ShiftDraft): ShiftRow => ({
  ...draft,
  id: `${PLANNED_SHIFT_ID_PREFIX}${draft.shiftTemplateId}|${draft.date}|${draft.memberId}`,
  checkInAt: null,
  checkOutAt: null,
  checkInLateMinutes: null,
  workingMinutes: null,
  handoverNote: null,
  cancelReason: null,
  cancelCategory: null,
  cancelledAt: null,
  attendanceSource: null,
  needsCover: false,
  requestId: null,
  originShiftId: null,
  savedAt: null,
  cancelledById: null,
  cancelledViaRequest: false,
  isLateCancel: false,
  previousStartTime: null,
  previousEndTime: null,
  cancelSeenAt: null,
  isManuallyEdited: false,
  crispNotesConfirmed: false,
  autoClosedAt: null,
});

// Fixed rows are written only up to the registration week (edge 4); a later
// week would read as all empty. Its fixed staffing is planned here in memory,
// the way ensureWeekShifts would write it, so those seats count as taken.
export const planVirtualFixedRows = ({
  weekStarts,
  registrationWeek,
  templates,
  members,
  holidays,
  rows,
  now,
}: {
  weekStarts: string[];
  registrationWeek: string;
  templates: ShiftTemplateRow[];
  members: Pick<ShiftMemberRow, 'memberId' | 'isActive'>[];
  holidays: Pick<
    SpecialDayRow,
    'kind' | 'month' | 'day' | 'date' | 'multiplier'
  >[];
  rows: Pick<
    ShiftRow,
    | 'shiftTemplateId'
    | 'date'
    | 'memberId'
    | 'source'
    | 'status'
    | 'originShiftId'
  >[];
  now: Date;
}): ShiftRow[] => {
  const activeMemberIds = new Set(
    members.flatMap((member) =>
      member.isActive && member.memberId !== null ? [member.memberId] : [],
    ),
  );
  const plannableTemplates = templates.map((template) => ({
    ...template,
    fixedMemberIds: (template.fixedMemberIds ?? []).filter((memberId) =>
      activeMemberIds.has(memberId),
    ),
  }));

  return [...new Set(weekStarts)]
    .filter((weekStart) => weekStart > registrationWeek)
    .flatMap((weekStart) => {
      const lastDay = addDaysToIsoDate(weekStart, LAST_DAY_OFFSET);

      return planFixedShifts({
        weekStart,
        templates: plannableTemplates,
        existing: rows.filter(
          (row) => row.date >= weekStart && row.date <= lastDay,
        ),
        holidays,
      });
    })
    .filter((draft) => Date.parse(draft.startsAt) > now.getTime())
    .map(toPlannedRow);
};
