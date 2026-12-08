import { type ConnectionStatus } from '../utils/build-connection-status.util';
import { type SettingsMemberEntry } from './settings-member-entry';
import { type ShiftMember } from './shift-member';
import { type ShiftSettings } from './shift-settings';
import { type ShiftTemplateRow } from './shift-template-row';
import { type SpecialDayRow } from './special-day-row';

// GET /cs-shift/settings, as the Settings tab reads it.
export type SettingsTemplate = ShiftTemplateRow & {
  fixedMemberIds: string[];
  allowedMemberIds: string[];
};

export type SettingsOverview = {
  settings: ShiftSettings;
  templates: SettingsTemplate[];
  holidays: SpecialDayRow[];
  members: SettingsMemberEntry[];
  workspaceMembers: ShiftMember[];
  connections: ConnectionStatus;
};
