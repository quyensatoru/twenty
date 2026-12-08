import { type WeekRegistrationSummary } from '../utils/summarize-week-registration.util';
import { type RegistrationShiftRow } from './registration-shift-row';
import { type ShiftSettings } from './shift-settings';
import { type ShiftTemplateRow } from './shift-template-row';

// FIXED rows are generated and locked for a CS, EDITABLE ones are the member's
// own picks, CARRIED ones (takeover pieces, OT, rows on retired templates)
// count but registration never echoes or changes them.
export type RegistrationRowKind = 'FIXED' | 'EDITABLE' | 'CARRIED';

export type RegistrationOverviewTemplate = Pick<
  ShiftTemplateRow,
  | 'id'
  | 'name'
  | 'code'
  | 'startTime'
  | 'endTime'
  | 'dayKind'
  | 'headcount'
  | 'isRequired'
  | 'minHours'
  | 'maxHours'
  | 'color'
>;

export type RegistrationOverviewRow = RegistrationShiftRow & {
  kind: RegistrationRowKind;
  isLocked: boolean;
  canCancel: boolean;
};

export type RegistrationTeamRow = Pick<
  RegistrationShiftRow,
  | 'id'
  | 'date'
  | 'shiftTemplateId'
  | 'startTime'
  | 'endTime'
  | 'startsAt'
  | 'endsAt'
  | 'originShiftId'
  | 'memberId'
> & { memberName: string | null };

export type RegistrationLimits = Pick<
  ShiftSettings,
  | 'minWeeklyHours'
  | 'minWeekdayShifts'
  | 'weekendShiftsMin'
  | 'weekendShiftsMax'
  | 'lateCancelHours'
>;

// GET /cs-shift/registration, as the Registration tab reads it.
export type RegistrationOverview = {
  weekStart: string;
  memberId: string;
  memberName: string | null;
  editableUntil: string;
  isEditable: boolean;
  submittedAt: string | null;
  firstSubmittedAt: string | null;
  limits: RegistrationLimits;
  summary: WeekRegistrationSummary;
  templates: RegistrationOverviewTemplate[];
  myRows: RegistrationOverviewRow[];
  teamRows: RegistrationTeamRow[];
  // Seats per slot (`templateId|date`) others account for, open or freed
  // seats included: those are taken through Requests, not this grid.
  takenSeats: Record<string, number>;
};
