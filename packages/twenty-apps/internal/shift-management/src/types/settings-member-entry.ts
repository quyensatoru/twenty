import { type MemberWarning } from '../utils/build-member-warnings.util';
import { type ShiftMemberRow } from './shift-member-row';

// A shiftMember row as the Settings members table shows it.
export type SettingsMemberEntry = ShiftMemberRow & {
  name: string | null;
  email: string | null;
  warnings: MemberWarning[];
};
