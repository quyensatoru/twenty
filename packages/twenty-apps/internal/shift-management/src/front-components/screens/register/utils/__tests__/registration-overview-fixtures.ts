import {
  type RegistrationOverview,
  type RegistrationOverviewRow,
  type RegistrationOverviewTemplate,
  type RegistrationRowKind,
  type RegistrationTeamRow,
} from '../../../../../types/registration-overview';
import { type RegistrationShiftRow } from '../../../../../types/registration-shift-row';
import {
  DEM_THEM,
  SETTINGS,
  WEEK_START,
  WEEKEND_CHIEU,
  WEEKEND_SANG,
  WEEKEND_TOI,
  WEEKEND_TOI_MUON,
} from '../../../../../utils/__tests__/registration-fixtures';
import { type RegistrationTemplate } from '../../../../../utils/registration-rows.util';
import { summarizeWeekRegistration } from '../../../../../utils/summarize-week-registration.util';

// Wednesday 25/11 10:00 ICT: next week (30/11) is open until Sunday 29/11 23:59.
export const OPEN_NOW = new Date('2026-11-25T03:00:00Z');
// 00:00:30 Monday 30/11 ICT: the deadline has passed.
export const AFTER_DEADLINE = new Date('2026-11-29T17:00:30Z');
// Friday 04/12 13:40 ICT: 30h20m before the Saturday 05/12 20:00 shift.
export const FRIDAY_AFTERNOON = new Date('2026-12-04T06:40:00Z');
export const DEADLINE = '2026-11-29T16:59:00.000Z';

export const toOverviewTemplate = (
  template: RegistrationTemplate,
): RegistrationOverviewTemplate => ({
  id: template.id,
  name: template.name,
  code: template.code,
  startTime: template.startTime,
  endTime: template.endTime,
  dayKind: template.dayKind,
  headcount: template.headcount,
  isRequired: template.minHours === null,
  minHours: template.minHours,
  maxHours: template.maxHours,
  color: null,
});

export const OVERVIEW_TEMPLATES = [
  DEM_THEM,
  WEEKEND_SANG,
  WEEKEND_CHIEU,
  WEEKEND_TOI,
  WEEKEND_TOI_MUON,
].map(toOverviewTemplate);

export const toOverviewRow = (
  row: RegistrationShiftRow,
  kind: RegistrationRowKind,
  canCancel = kind === 'EDITABLE',
): RegistrationOverviewRow => ({
  ...row,
  kind,
  isLocked: kind === 'FIXED',
  canCancel,
});

export const toTeamRow = (
  row: RegistrationShiftRow,
  memberName: string,
): RegistrationTeamRow => ({
  id: row.id,
  date: row.date,
  shiftTemplateId: row.shiftTemplateId,
  startTime: row.startTime,
  endTime: row.endTime,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  originShiftId: row.originShiftId,
  memberId: row.memberId,
  memberName,
});

export const buildOverview = (
  overrides: Partial<RegistrationOverview> = {},
): RegistrationOverview => ({
  weekStart: WEEK_START,
  memberId: 'member-1',
  memberName: 'An',
  editableUntil: DEADLINE,
  isEditable: true,
  submittedAt: null,
  firstSubmittedAt: null,
  limits: {
    minWeeklyHours: SETTINGS.minWeeklyHours,
    minWeekdayShifts: SETTINGS.minWeekdayShifts,
    weekendShiftsMin: SETTINGS.weekendShiftsMin,
    weekendShiftsMax: SETTINGS.weekendShiftsMax,
    lateCancelHours: SETTINGS.lateCancelHours,
  },
  summary: summarizeWeekRegistration({ shifts: [], settings: SETTINGS }),
  templates: OVERVIEW_TEMPLATES,
  myRows: [],
  teamRows: [],
  takenSeats: {},
  ...overrides,
});
