import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import { type DesiredSlot } from '../types/desired-slot';
import { type RegistrationError } from '../types/registration-error';
import { type RegistrationShiftRow } from '../types/registration-shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { addHoursToTime } from './add-hours-to-time.util';
import { formatDayMonth } from './format-day-month.util';
import { getRootShiftId } from './plan-takeover-split.util';
import {
  buildRowSlotKey,
  buildSlotKey,
  isActiveAssignment,
  isRegistrableTemplate,
  isTemplateAllowedFor,
  isVariableLengthTemplate,
  readRowMinutes,
  splitMemberRows,
  type RegistrationTemplate,
} from './registration-rows.util';
import {
  roleMeetsAccessLevel,
  type ShiftRole,
} from './resolve-shift-role.util';
import { addDaysToIsoDate, getWeekdayIndex } from './shift-calendar.util';
import { computeShiftInstants, minutesBetween } from './shift-instant.util';
import { countOtherSeatsBySlot } from './slot-seats.util';
import {
  summarizeWeekRegistration,
  type WeekRegistrationSummary,
} from './summarize-week-registration.util';

type RegistrationSettings = Pick<
  ShiftSettings,
  | 'minWeeklyHours'
  | 'minWeekdayShifts'
  | 'weekendShiftsMin'
  | 'weekendShiftsMax'
>;

export type WeekRegistrationValidation = WeekRegistrationSummary & {
  errors: RegistrationError[];
  // A CS tried to change a FIXED row: the route answers 403, not a form error.
  touchesLockedShift: boolean;
};

type Interval = { start: number; end: number };

type ProjectedShift = {
  date: string;
  minutes: number;
  countsTowardRules: boolean;
  interval: Interval | null;
  isChanged: boolean;
};

const MILLISECONDS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const DAYS_PER_WEEK = 7;

const roundHours = (minutes: number): number =>
  Math.round((minutes / MINUTES_PER_HOUR) * 100) / 100;

const readRowInterval = (row: RegistrationShiftRow): Interval | null => {
  if (row.startsAt !== null && row.endsAt !== null) {
    return { start: Date.parse(row.startsAt), end: Date.parse(row.endsAt) };
  }

  if (row.startTime === null || row.endTime === null) {
    return null;
  }

  const { startsAt, endsAt } = computeShiftInstants({
    date: row.date,
    startTime: row.startTime,
    endTime: row.endTime,
  });

  return { start: Date.parse(startsAt), end: Date.parse(endsAt) };
};

// Hours a member gave back may have been claimed by someone else; every piece
// of one original row shares its root, so growing must not run into any of them.
const isGrowTakenOver = (
  row: RegistrationShiftRow,
  hours: number,
  otherMemberRows: RegistrationShiftRow[],
): boolean => {
  const interval = readRowInterval(row);

  if (interval === null) {
    return false;
  }

  const grownEnd =
    interval.start + hours * MINUTES_PER_HOUR * MILLISECONDS_PER_MINUTE;

  return otherMemberRows.some((other) => {
    const otherInterval = readRowInterval(other);

    return (
      other.id !== row.id &&
      getRootShiftId(other) === getRootShiftId(row) &&
      otherInterval !== null &&
      otherInterval.start < grownEnd &&
      interval.start < otherInterval.end
    );
  });
};

const hasStarted = (row: RegistrationShiftRow, now: Date): boolean =>
  row.startsAt !== null && Date.parse(row.startsAt) <= now.getTime();

const buildStartedError = (row: RegistrationShiftRow): RegistrationError => ({
  message: '{template} on {date} has already started and cannot be changed.',
  values: {
    template: row.templateName ?? row.templateCode ?? '',
    date: formatDayMonth(row.date),
  },
});

// `deadline` binds a CS only; a manager registering for someone may still edit
// after it. After it a CS may only remove or shorten their own saved rows, and
// then the weekly minimums no longer apply: giving hours back is flagged late,
// not refused. `currentRows` is every row of the week (any member): the
// member's own are told apart by `member`, the others decide whether a slot is
// taken.
export const validateWeekRegistration = ({
  member,
  role,
  weekStart,
  templates,
  currentRows,
  desired,
  settings,
  now,
  deadline,
  takenSeatsBySlot,
}: {
  member: { memberId: string };
  role: ShiftRole;
  weekStart: string;
  templates: RegistrationTemplate[];
  currentRows: RegistrationShiftRow[];
  desired: DesiredSlot[];
  settings: RegistrationSettings;
  now: Date;
  deadline: Date;
  // Seats per slot held by others (`countOtherSeatsBySlot`), when the caller
  // has more rows than `currentRows`: the front only knows the held ones.
  takenSeatsBySlot?: Readonly<Record<string, number>>;
}): WeekRegistrationValidation => {
  const errors: RegistrationError[] = [];
  const isManager = roleMeetsAccessLevel(role, 'MANAGE');
  const templatesById = new Map(
    templates.map((template) => [template.id, template]),
  );
  const { fixedRows, editableRows, carriedRows } = splitMemberRows({
    rows: currentRows,
    memberId: member.memberId,
    templatesById,
  });
  const otherMemberRows = currentRows.filter(
    (row) => row.memberId !== member.memberId && isActiveAssignment(row),
  );
  const seatsInRows = countOtherSeatsBySlot(currentRows, member.memberId);
  const weekDates = new Set(
    Array.from({ length: DAYS_PER_WEEK }, (_unused, index) =>
      addDaysToIsoDate(weekStart, index),
    ),
  );
  const fixedKeys = new Set(fixedRows.map(buildRowSlotKey));
  const editableRowsByKey = new Map<string, RegistrationShiftRow[]>();

  for (const row of editableRows) {
    const key = buildRowSlotKey(row);

    editableRowsByKey.set(key, [...(editableRowsByKey.get(key) ?? []), row]);
  }

  // Past the deadline a CS may only remove or shrink saved rows (cancelling is
  // allowed and flagged late), so the weekly minimums no longer apply.
  const isAfterDeadline = !isManager && now.getTime() > deadline.getTime();
  let isAddingAfterDeadline = false;
  let isGivingBackHours = false;

  const desiredByKey = new Map<string, DesiredSlot>();
  const resizedHoursByRowId = new Map<string, number>();
  const newShifts: ProjectedShift[] = [];
  let touchesLockedShift = false;

  // Pushes the error itself; returns the accepted hours, or null when the
  // slot must be skipped.
  const readHours = ({
    template,
    slot,
    values,
    isRequired,
  }: {
    template: RegistrationTemplate;
    slot: DesiredSlot;
    values: Record<string, string | number>;
    isRequired: boolean;
  }): { isValid: boolean; hours: number | null } => {
    if (!isVariableLengthTemplate(template)) {
      if (slot.hours === undefined) {
        return { isValid: true, hours: null };
      }

      errors.push({
        message: '{template} on {date} has a fixed length.',
        values,
      });

      return { isValid: false, hours: null };
    }

    const minimumHours = template.minHours ?? 0;
    const maximumHours = template.maxHours ?? 0;

    if (slot.hours === undefined && !isRequired) {
      return { isValid: true, hours: null };
    }

    if (
      slot.hours === undefined ||
      !Number.isInteger(slot.hours) ||
      slot.hours < minimumHours ||
      slot.hours > maximumHours
    ) {
      errors.push({
        message:
          'Hours for {template} on {date} must be a whole number from {minimumHours} to {maximumHours}.',
        values: { ...values, minimumHours, maximumHours },
      });

      return { isValid: false, hours: null };
    }

    return { isValid: true, hours: slot.hours };
  };

  for (const slot of desired) {
    const key = buildSlotKey(slot.templateId, slot.date);
    const template = templatesById.get(slot.templateId);
    const values = {
      template: template?.name ?? slot.templateId,
      date: formatDayMonth(slot.date),
    };

    if (desiredByKey.has(key)) {
      errors.push({ message: '{template} on {date} is listed twice.', values });
      continue;
    }

    desiredByKey.set(key, slot);

    if (!weekDates.has(slot.date)) {
      errors.push({
        message: '{date} is not in the selected week.',
        values: { date: values.date },
      });
      continue;
    }

    if (fixedKeys.has(key)) {
      if (slot.hours !== undefined) {
        errors.push({
          message: '{template} on {date} has a fixed length.',
          values,
        });

        if (!isManager) {
          touchesLockedShift = true;
        }
      }

      continue;
    }

    const editableHeld = editableRowsByKey.get(key);

    if (editableHeld !== undefined && template !== undefined) {
      const { isValid, hours } = readHours({
        template,
        slot,
        values,
        isRequired: false,
      });
      const [primaryRow] = editableHeld;
      const currentMinutes = readRowMinutes(primaryRow);

      if (
        isValid &&
        hours !== null &&
        hours * MINUTES_PER_HOUR !== currentMinutes
      ) {
        const isGrowing = hours * MINUTES_PER_HOUR > currentMinutes;

        // Pieces belong to the takeover flow: their hours stay as handed over.
        if (primaryRow.originShiftId !== null) {
          errors.push({
            message:
              '{template} on {date} was taken over from someone; it can only be dropped, not resized.',
            values,
          });
        } else if (isAfterDeadline && isGrowing) {
          isAddingAfterDeadline = true;
        } else if (
          isGrowing &&
          isGrowTakenOver(primaryRow, hours, otherMemberRows)
        ) {
          errors.push({
            message:
              'Someone has taken over hours of {template} on {date}; it cannot grow back over them.',
            values,
          });
        } else {
          resizedHoursByRowId.set(primaryRow.id, hours);

          if (!isGrowing) {
            isGivingBackHours = true;
          }

          if (hasStarted(primaryRow, now)) {
            errors.push(buildStartedError(primaryRow));
          }
        }
      }

      continue;
    }

    if (isAfterDeadline) {
      isAddingAfterDeadline = true;
      continue;
    }

    if (template === undefined) {
      errors.push({ message: 'This shift is not available.' });
      continue;
    }

    if (!isRegistrableTemplate(template)) {
      errors.push({
        message: '{template} on {date} cannot be registered.',
        values,
      });
      continue;
    }

    if (
      !(WEEK_DAY_INDEXES_BY_DAY_KIND[template.dayKind ?? ''] ?? []).includes(
        getWeekdayIndex(slot.date),
      )
    ) {
      errors.push({
        message: '{template} is not offered on {date}.',
        values,
      });
      continue;
    }

    const { isValid, hours } = readHours({
      template,
      slot,
      values,
      isRequired: true,
    });

    if (!isValid) {
      continue;
    }

    if (!isManager && !isTemplateAllowedFor(template, member.memberId)) {
      errors.push({
        message: 'You cannot register {template} on {date}.',
        values,
      });
      continue;
    }

    const takenCount = Math.max(
      seatsInRows[key] ?? 0,
      takenSeatsBySlot?.[key] ?? 0,
    );

    if (takenCount >= template.headcount) {
      errors.push({
        message: '{template} on {date} is already taken.',
        values,
      });
      continue;
    }

    const { startsAt, endsAt } = computeShiftInstants({
      date: slot.date,
      startTime: template.startTime,
      endTime:
        hours === null
          ? template.endTime
          : addHoursToTime(template.startTime, hours),
    });

    if (Date.parse(startsAt) <= now.getTime()) {
      errors.push({
        message: 'Cannot register a shift whose time has already passed.',
      });
      continue;
    }

    newShifts.push({
      date: slot.date,
      minutes: minutesBetween(startsAt, endsAt),
      countsTowardRules: true,
      interval: { start: Date.parse(startsAt), end: Date.parse(endsAt) },
      isChanged: true,
    });
  }

  for (const row of fixedRows) {
    if (desiredByKey.has(buildRowSlotKey(row))) {
      continue;
    }

    if (!isManager) {
      touchesLockedShift = true;
    } else if (hasStarted(row, now)) {
      errors.push(buildStartedError(row));
    }
  }

  for (const row of editableRows) {
    if (desiredByKey.has(buildRowSlotKey(row))) {
      continue;
    }

    isGivingBackHours = true;

    if (hasStarted(row, now)) {
      errors.push(buildStartedError(row));
    }
  }

  if (isAfterDeadline && (isAddingAfterDeadline || !isGivingBackHours)) {
    errors.push({ message: 'Registration for this week is closed.' });
  }

  if (touchesLockedShift) {
    errors.push({
      message: 'Fixed shifts cannot be changed. Send a leave request instead.',
    });
  }

  // A CS cannot drop a fixed row, so it stays in the totals even when the
  // request leaves it out.
  const keptRows = [
    ...fixedRows.filter(
      (row) => !isManager || desiredByKey.has(buildRowSlotKey(row)),
    ),
    ...editableRows.filter((row) => desiredByKey.has(buildRowSlotKey(row))),
    ...carriedRows,
  ];
  const projectedShifts: ProjectedShift[] = [
    ...keptRows.map((row) => {
      const resizedHours = resizedHoursByRowId.get(row.id);
      const interval = readRowInterval(row);

      return {
        date: row.date,
        minutes:
          resizedHours === undefined
            ? readRowMinutes(row)
            : resizedHours * MINUTES_PER_HOUR,
        countsTowardRules: row.source !== 'OT',
        interval:
          resizedHours === undefined || interval === null
            ? interval
            : {
                start: interval.start,
                end:
                  interval.start +
                  resizedHours * MINUTES_PER_HOUR * MILLISECONDS_PER_MINUTE,
              },
        isChanged: resizedHours !== undefined,
      };
    }),
    ...newShifts,
  ];
  const overlappingDates = new Set<string>();

  for (const [index, shift] of projectedShifts.entries()) {
    const { interval } = shift;

    if (!shift.isChanged || interval === null) {
      continue;
    }

    for (const [otherIndex, other] of projectedShifts.entries()) {
      if (
        otherIndex !== index &&
        other.interval !== null &&
        interval.start < other.interval.end &&
        other.interval.start < interval.end
      ) {
        overlappingDates.add(shift.date);
      }
    }
  }

  for (const date of overlappingDates) {
    errors.push({
      message: 'Shifts overlap on {date}.',
      values: { date: formatDayMonth(date) },
    });
  }

  const summary = summarizeWeekRegistration({
    shifts: projectedShifts.filter((shift) => shift.countsTowardRules),
    settings,
  });

  if (!isAfterDeadline && !summary.rules.minHours.ok) {
    errors.push({
      message: 'Missing {missingHours}h of the {minimumHours}h minimum.',
      values: {
        missingHours: roundHours(summary.missingMinutes),
        minimumHours: settings.minWeeklyHours,
      },
    });
  }

  if (!isAfterDeadline && !summary.rules.weekdayShifts.ok) {
    errors.push({
      message: 'Need at least {minimum} weekday shifts, you have {actual}.',
      values: {
        minimum: summary.rules.weekdayShifts.minimum,
        actual: summary.rules.weekdayShifts.actual,
      },
    });
  }

  const { weekendShifts } = summary.rules;

  if (
    isAfterDeadline
      ? weekendShifts.actual > weekendShifts.maximum
      : !weekendShifts.ok
  ) {
    errors.push({
      message: 'Need {minimum} to {maximum} weekend shifts, you have {actual}.',
      values: {
        minimum: summary.rules.weekendShifts.minimum,
        maximum: summary.rules.weekendShifts.maximum,
        actual: summary.rules.weekendShifts.actual,
      },
    });
  }

  return { ...summary, errors, touchesLockedShift };
};
