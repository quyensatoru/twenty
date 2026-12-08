import { SHIFT_REGISTRATION_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type RegistrationShiftRow } from '../../types/registration-shift-row';
import { type ShiftSettings } from '../../types/shift-settings';
import { type ShiftTemplateRow } from '../../types/shift-template-row';
import { type ShiftWeekSubmissionRow } from '../../types/shift-week-submission-row';
import { type SpecialDayRow } from '../../types/special-day-row';
import { addDaysToIsoDate } from '../../utils/shift-calendar.util';
import { ensureWeekShifts } from './ensure-week-shifts.util';
import { fetchWeekSubmission } from './fetch-week-submission.util';
import { listActiveSpecialDays } from './list-active-special-days.util';
import { listActiveTemplates } from './list-active-templates.util';
import { listShiftsInRange } from './list-shifts-in-range.util';
import { readShiftSettings } from './read-shift-settings.util';

const LAST_DAY_OFFSET = 6;

export type RegistrationWeek = {
  settings: ShiftSettings;
  templates: ShiftTemplateRow[];
  holidays: SpecialDayRow[];
  // Every member's rows of the week, whatever their status.
  rows: RegistrationShiftRow[];
  submission: ShiftWeekSubmissionRow | null;
};

// Both registration routes read the week the same way, and both generate the
// fixed rows first so a CS never sees (or saves over) a week without them.
export const loadRegistrationWeek = async ({
  client,
  weekStart,
  memberId,
  now,
}: {
  client: ApiClient;
  weekStart: string;
  memberId: string;
  now: Date;
}): Promise<RegistrationWeek> => {
  await ensureWeekShifts(client, weekStart, now);

  const [settings, templates, holidays, rows, submission] = await Promise.all([
    readShiftSettings(client),
    listActiveTemplates(client),
    listActiveSpecialDays(client),
    listShiftsInRange<RegistrationShiftRow>({
      client,
      fromDate: weekStart,
      toDate: addDaysToIsoDate(weekStart, LAST_DAY_OFFSET),
      selection: { ...SHIFT_REGISTRATION_SELECTION },
    }),
    fetchWeekSubmission(client, weekStart, memberId),
  ]);

  return { settings, templates, holidays, rows, submission };
};
