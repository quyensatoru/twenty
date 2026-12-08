import { type DesiredSlot } from '../../../../types/desired-slot';
import { type RegistrationError } from '../../../../types/registration-error';
import {
  type RegistrationOverview,
  type RegistrationOverviewRow,
  type RegistrationTeamRow,
} from '../../../../types/registration-overview';
import { type RegistrationShiftRow } from '../../../../types/registration-shift-row';
import { isLateCancel } from '../../../../utils/is-late-cancel.util';
import { readRowMinutes } from '../../../../utils/registration-rows.util';
import { type ShiftRole } from '../../../../utils/resolve-shift-role.util';
import {
  validateWeekRegistration,
  type WeekRegistrationValidation,
} from '../../../../utils/validate-week-registration.util';
import {
  buildDesiredSlots,
  readPickMinutes,
  readSavedRowsByKey,
  readTemplatesById,
  type RegistrationPicks,
} from './registration-picks.util';

const MINUTES_PER_HOUR = 60;

// The validator's three weekly-rule messages; the summary card shows those
// rules as ticks, so the error list under the button leaves them out.
const WEEK_RULE_ERROR_MESSAGES: ReadonlySet<string> = new Set([
  'Missing {missingHours}h of the {minimumHours}h minimum.',
  'Need at least {minimum} weekday shifts, you have {actual}.',
  'Need {minimum} to {maximum} weekend shifts, you have {actual}.',
]);

export type RegistrationCheck = {
  desired: DesiredSlot[];
  validation: WeekRegistrationValidation;
  formErrors: RegistrationError[];
};

// The route serves only the rows of other members that the screen may show,
// already filtered to active ones.
const toValidatorTeamRow = (
  row: RegistrationTeamRow,
): RegistrationShiftRow => ({
  id: row.id,
  date: row.date,
  status: 'UPCOMING',
  memberId: row.memberId,
  shiftTemplateId: row.shiftTemplateId,
  templateCode: null,
  templateName: null,
  startTime: row.startTime,
  endTime: row.endTime,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  source: null,
  savedAt: null,
  previousStartTime: null,
  previousEndTime: null,
  isLateCancel: false,
  originShiftId: row.originShiftId,
  cancelledAt: null,
  cancelledViaRequest: false,
});

// Runs the server's own decider on the form, so the screen refuses exactly
// what the save would refuse.
export const checkRegistration = ({
  overview,
  role,
  picks,
  now,
}: {
  overview: RegistrationOverview;
  role: ShiftRole;
  picks: RegistrationPicks;
  now: Date;
}): RegistrationCheck => {
  const desired = buildDesiredSlots(overview, picks);
  const validation = validateWeekRegistration({
    member: { memberId: overview.memberId },
    role,
    weekStart: overview.weekStart,
    // The route already dropped the templates this member may not pick.
    templates: overview.templates.map((template) => ({
      ...template,
      allowedMemberIds: [],
    })),
    currentRows: [
      ...overview.myRows,
      ...overview.teamRows.map(toValidatorTeamRow),
    ],
    desired,
    settings: overview.limits,
    now,
    deadline: new Date(overview.editableUntil),
    takenSeatsBySlot: overview.takenSeats,
  });

  return {
    desired,
    validation,
    formErrors: validation.errors.filter(
      (error) => !WEEK_RULE_ERROR_MESSAGES.has(error.message),
    ),
  };
};

export type HoursBreakdown = {
  fixedMinutes: number;
  extraNightMinutes: number;
  weekendMinutes: number;
  otherMinutes: number;
};

// Splits the week's hours the way the summary card lists them; OT never
// counts toward the weekly rules, so it is left out like the validator does.
export const buildHoursBreakdown = (
  overview: Pick<RegistrationOverview, 'myRows' | 'templates'>,
  picks: RegistrationPicks,
): HoursBreakdown => {
  const templatesById = readTemplatesById(overview.templates);
  const savedRowsByKey = readSavedRowsByKey(overview.myRows);
  const breakdown: HoursBreakdown = {
    fixedMinutes: 0,
    extraNightMinutes: 0,
    weekendMinutes: 0,
    otherMinutes: 0,
  };

  for (const row of overview.myRows) {
    if (row.source === 'OT') {
      continue;
    }

    if (row.kind === 'FIXED') {
      breakdown.fixedMinutes += readRowMinutes(row);
    } else if (row.kind === 'CARRIED') {
      breakdown.otherMinutes += readRowMinutes(row);
    }
  }

  for (const [key, pick] of Object.entries(picks)) {
    const template = templatesById.get(pick.templateId);
    const minutes = readPickMinutes({
      pick,
      template,
      savedRow: savedRowsByKey.get(key),
    });

    if (template?.dayKind === 'WEEKEND') {
      breakdown.weekendMinutes += minutes;
    } else {
      breakdown.extraNightMinutes += minutes;
    }
  }

  return breakdown;
};

export type RegistrationLoss = {
  row: RegistrationOverviewRow;
  isLateCancel: boolean;
};

// Saved hours the form gives back: these tell the managers on save (spec 4.3).
export const listRegistrationLosses = ({
  overview,
  picks,
  now,
}: {
  overview: Pick<RegistrationOverview, 'myRows' | 'templates' | 'limits'>;
  picks: RegistrationPicks;
  now: Date;
}): {
  droppedWeekend: RegistrationLoss[];
  reducedNights: RegistrationLoss[];
} => {
  const templatesById = readTemplatesById(overview.templates);
  const droppedWeekend: RegistrationLoss[] = [];
  const reducedNights: RegistrationLoss[] = [];

  for (const [key, row] of readSavedRowsByKey(overview.myRows)) {
    const pick = picks[key];
    const isWeekend =
      templatesById.get(row.shiftTemplateId ?? '')?.dayKind === 'WEEKEND';
    const isDropped = pick === undefined;
    const isShrunk =
      pick !== undefined &&
      pick.hours !== null &&
      pick.hours * MINUTES_PER_HOUR < readRowMinutes(row);

    if (!isDropped && !isShrunk) {
      continue;
    }

    const loss = {
      row,
      isLateCancel: isLateCancel({
        startsAt: row.startsAt,
        now,
        lateCancelHours: overview.limits.lateCancelHours,
      }),
    };

    if (isWeekend && isDropped) {
      droppedWeekend.push(loss);
    } else {
      reducedNights.push(loss);
    }
  }

  return { droppedWeekend, reducedNights };
};
