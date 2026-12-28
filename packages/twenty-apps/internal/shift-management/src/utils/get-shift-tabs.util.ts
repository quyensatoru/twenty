import { type ShiftRole } from './resolve-shift-role.util';

export type ShiftTabKey =
  | 'schedule'
  | 'attendance'
  | 'crisp'
  | 'requests'
  | 'reviews'
  | 'timesheet'
  | 'bonus'
  | 'settings'
  | 'my-shift'
  | 'register'
  | 'team-schedule';

const MANAGEMENT_TABS: readonly ShiftTabKey[] = [
  'schedule',
  'attendance',
  'crisp',
  'requests',
  'reviews',
  'timesheet',
  'bonus',
  'settings',
];

const MEMBER_TABS: readonly ShiftTabKey[] = [
  'my-shift',
  'register',
  'team-schedule',
  // Read-only for a CS (spec 2.1, AC-2).
  'attendance',
  'crisp',
  'reviews',
  'requests',
  // Own row only: confirm or dispute it (spec 2.2, spec 9 step 3).
  'timesheet',
  'bonus',
];

export const getShiftTabs = (role: ShiftRole): ShiftTabKey[] =>
  role === 'CS' ? [...MEMBER_TABS] : [...MANAGEMENT_TABS];
