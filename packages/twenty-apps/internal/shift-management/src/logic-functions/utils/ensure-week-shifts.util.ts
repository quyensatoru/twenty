import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../../constants/week-day-indexes-by-day-kind';
import { type ApiClient } from '../../types/api-client';
import { type ShiftRow } from '../../types/shift-row';
import { planFixedShifts } from '../../utils/plan-fixed-shifts.util';
import { addDaysToIsoDate } from '../../utils/shift-calendar.util';
import { createShift } from './create-shift.util';
import {
  isGenerationKeyTaken,
  listHeldGenerationKeys,
} from './find-shift-generation-keys.util';
import { listActiveSpecialDays } from './list-active-special-days.util';
import { listActiveTemplates } from './list-active-templates.util';
import { listShiftMembers } from './list-shift-members.util';
import { listShiftsInRange } from './list-shifts-in-range.util';

const EXISTING_SHIFT_SELECTION = {
  shiftTemplateId: true,
  date: true,
  memberId: true,
  source: true,
  status: true,
  originShiftId: true,
};

type ExistingShift = Pick<
  ShiftRow,
  | 'shiftTemplateId'
  | 'date'
  | 'memberId'
  | 'source'
  | 'status'
  | 'originShiftId'
>;

const LAST_WEEKDAY_INDEX = Math.max(...WEEK_DAY_INDEXES_BY_DAY_KIND.WEEKDAY);

// Creates the fixed rows of one week that do not exist yet; safe to call from
// the tick and from lazy reads alike. Each row carries a unique generationKey
// that soft-deleted rows keep holding: keys already held are skipped up front,
// and when two calls race the refused insert is read as "already created".
// Slots that have already started are left alone: a template edited mid-week
// must not invent past rows the tick would then mark absent.
export const ensureWeekShifts = async (
  client: ApiClient,
  weekStart: string,
  now: Date = new Date(),
): Promise<ShiftRow[]> => {
  const [templates, holidays, members, existing] = await Promise.all([
    listActiveTemplates(client),
    listActiveSpecialDays(client),
    listShiftMembers(client),
    listShiftsInRange<ExistingShift>({
      client,
      fromDate: weekStart,
      toDate: addDaysToIsoDate(weekStart, LAST_WEEKDAY_INDEX),
      selection: EXISTING_SHIFT_SELECTION,
    }),
  ]);

  // A member who left keeps their id in the template but must get no new rows.
  const activeMemberIds = new Set(
    members.flatMap((member) =>
      member.isActive && member.memberId !== null ? [member.memberId] : [],
    ),
  );
  const drafts = planFixedShifts({
    weekStart,
    templates: templates.map((template) => ({
      ...template,
      fixedMemberIds: (template.fixedMemberIds ?? []).filter((memberId) =>
        activeMemberIds.has(memberId),
      ),
    })),
    existing,
    holidays,
  }).filter((draft) => Date.parse(draft.startsAt) > now.getTime());

  const heldKeys = await listHeldGenerationKeys(
    client,
    drafts.map((draft) => draft.generationKey),
  );
  const created: ShiftRow[] = [];

  // One at a time: a failure leaves a prefix written, and the next call plans
  // exactly the rest.
  for (const draft of drafts.filter(
    (candidate) => !heldKeys.has(candidate.generationKey),
  )) {
    try {
      created.push(await createShift(client, draft));
    } catch (error) {
      const isDuplicate = await isGenerationKeyTaken(
        client,
        draft.generationKey,
      ).catch(() => false);

      if (!isDuplicate) {
        throw error;
      }
    }
  }

  return created;
};
