import { type RegistrationShiftRow } from '../types/registration-shift-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { minutesBetween } from './shift-instant.util';
import { getScheduledMinutes } from './shift-time.util';

export type RegistrationTemplate = Pick<
  ShiftTemplateRow,
  | 'id'
  | 'name'
  | 'code'
  | 'startTime'
  | 'endTime'
  | 'dayKind'
  | 'headcount'
  | 'allowedMemberIds'
  | 'minHours'
  | 'maxHours'
>;

const INACTIVE_STATUSES = ['CANCELLED', 'OPEN', 'UNFILLED'];

export const isActiveAssignment = (
  row: Pick<RegistrationShiftRow, 'memberId' | 'status'>,
): boolean => row.memberId !== null && !INACTIVE_STATUSES.includes(row.status);

export const buildSlotKey = (templateId: string, date: string): string =>
  `${templateId}|${date}`;

export const buildRowSlotKey = (
  row: Pick<RegistrationShiftRow, 'shiftTemplateId' | 'date'>,
): string => buildSlotKey(row.shiftTemplateId ?? '', row.date);

export const isVariableLengthTemplate = (
  template: Pick<RegistrationTemplate, 'minHours' | 'maxHours'>,
): boolean => template.minHours !== null && template.maxHours !== null;

// The kinds a member picks for themselves: a weekend slot or the extra night.
// A fixed weekday template is never registered, only generated.
export const isRegistrableTemplate = (
  template: Pick<RegistrationTemplate, 'dayKind' | 'minHours' | 'maxHours'>,
): boolean =>
  template.dayKind === 'WEEKEND' ||
  (template.dayKind === 'WEEKDAY' && isVariableLengthTemplate(template));

// An empty or missing list means everyone.
export const isTemplateAllowedFor = (
  template: Pick<RegistrationTemplate, 'allowedMemberIds'>,
  memberId: string,
): boolean => {
  const allowedMemberIds = template.allowedMemberIds ?? [];

  return allowedMemberIds.length === 0 || allowedMemberIds.includes(memberId);
};

export const readRowMinutes = (
  row: Pick<
    RegistrationShiftRow,
    'startsAt' | 'endsAt' | 'startTime' | 'endTime'
  >,
): number =>
  row.startsAt !== null && row.endsAt !== null
    ? minutesBetween(row.startsAt, row.endsAt)
    : getScheduledMinutes(row.startTime, row.endTime);

// Fixed rows are locked for a CS. Editable rows are the member's own picks on a
// registrable template. Everything else (takeover pieces on a fixed weekday,
// OT, legacy rows) is carried: it counts but registration cannot change it.
export const splitMemberRows = ({
  rows,
  memberId,
  templatesById,
}: {
  rows: RegistrationShiftRow[];
  memberId: string;
  templatesById: ReadonlyMap<string, RegistrationTemplate>;
}): {
  fixedRows: RegistrationShiftRow[];
  editableRows: RegistrationShiftRow[];
  carriedRows: RegistrationShiftRow[];
} => {
  const fixedRows: RegistrationShiftRow[] = [];
  const editableRows: RegistrationShiftRow[] = [];
  const carriedRows: RegistrationShiftRow[] = [];

  for (const row of rows) {
    if (row.memberId !== memberId || !isActiveAssignment(row)) {
      continue;
    }

    const template =
      row.shiftTemplateId === null
        ? undefined
        : templatesById.get(row.shiftTemplateId);

    if (row.source === 'FIXED') {
      fixedRows.push(row);
    } else if (
      row.source !== 'OT' &&
      template !== undefined &&
      isRegistrableTemplate(template)
    ) {
      editableRows.push(row);
    } else {
      carriedRows.push(row);
    }
  }

  return { fixedRows, editableRows, carriedRows };
};
