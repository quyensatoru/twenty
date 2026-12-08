import { t } from 'twenty-sdk/front-component';

import { type ShiftRole } from '../../../utils/resolve-shift-role.util';
import { type TemplateGroupKind } from './utils/template-table.util';

export const readDayKindLabel = (kind: TemplateGroupKind): string => {
  switch (kind) {
    case 'WEEKDAY':
      return t('Mon – Fri');
    case 'WEEKEND':
      return t('Sat – Sun');
    case 'HOLIDAY_OT':
      return t('Holiday & Tết OT');
    case 'OTHER':
      return t('Other');
  }
};

export const readMemberRoleLabel = (role: string): string => {
  switch (role as ShiftRole) {
    case 'ADMIN':
      return t('Admin');
    case 'MANAGER':
      return t('Manager');
    default:
      return 'CS';
  }
};

export const SHIFT_ROLE_VALUES: readonly ShiftRole[] = [
  'CS',
  'MANAGER',
  'ADMIN',
];
