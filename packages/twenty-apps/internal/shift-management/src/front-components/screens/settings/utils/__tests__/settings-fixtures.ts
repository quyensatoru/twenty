import { type SettingsMemberEntry } from '../../../../../types/settings-member-entry';
import { type SettingsTemplate } from '../../../../../types/settings-overview';

export const buildTemplate = (
  overrides: Partial<SettingsTemplate> = {},
): SettingsTemplate => ({
  id: 'template-1',
  name: 'Sáng',
  code: 'TC-TT-TR',
  startTime: '09:00',
  endTime: '14:00',
  dayKind: 'WEEKDAY',
  earlyCheckInMinutes: null,
  lateCheckOutMinutes: null,
  salaryPerHour: null,
  color: null,
  isActive: true,
  headcount: 1,
  isRequired: true,
  fixedMemberIds: [],
  allowedMemberIds: [],
  minHours: null,
  maxHours: null,
  ...overrides,
});

export const buildMemberEntry = (
  overrides: Partial<SettingsMemberEntry> = {},
): SettingsMemberEntry => ({
  id: 'row-lan',
  memberId: 'workspace-member-lan',
  memberRole: 'CS',
  crispName: 'Sophie',
  mattermostUserId: 'mm-lan',
  isActive: true,
  leftAt: null,
  name: 'Lan Nguyen',
  email: 'lan@example.com',
  warnings: [],
  ...overrides,
});
