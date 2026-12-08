import { type ShiftTemplateRow } from '../types/shift-template-row';

// The columns Settings may write. The pay and check-in columns the old system
// used stay out: nothing reads them any more.
export const TEMPLATE_INPUT_KEYS = [
  'name',
  'code',
  'startTime',
  'endTime',
  'dayKind',
  'headcount',
  'isRequired',
  'isActive',
  'fixedMemberIds',
  'allowedMemberIds',
  'minHours',
  'maxHours',
  'color',
] as const;

// A stored template as a candidate: what a partial save merges its changes
// over, and what the activity log records as the old value.
export const toTemplateRecord = (
  row: ShiftTemplateRow,
): Record<string, unknown> => ({
  name: row.name,
  code: row.code,
  startTime: row.startTime,
  endTime: row.endTime,
  dayKind: row.dayKind,
  headcount: row.headcount,
  isRequired: row.isRequired,
  isActive: row.isActive,
  fixedMemberIds: row.fixedMemberIds ?? [],
  allowedMemberIds: row.allowedMemberIds ?? [],
  minHours: row.minHours,
  maxHours: row.maxHours,
  color: row.color,
});
