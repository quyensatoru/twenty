export type ShiftTemplateRow = {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  dayKind: string | null;
  earlyCheckInMinutes: number | null;
  lateCheckOutMinutes: number | null;
  salaryPerHour: number | null;
  color: string | null;
  isActive: boolean;
  headcount: number;
  isRequired: boolean;
  // The two member lists hold workspaceMember ids; null reads as empty (the
  // RAW_JSON columns carry no database default).
  fixedMemberIds: string[] | null;
  allowedMemberIds: string[] | null;
  minHours: number | null;
  maxHours: number | null;
};
