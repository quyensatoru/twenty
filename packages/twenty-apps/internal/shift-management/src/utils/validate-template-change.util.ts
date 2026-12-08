import { readMinutesOfDay } from './read-minutes-of-day.util';
import { getScheduledMinutes } from './shift-time.util';

const DAY_KINDS = ['WEEKDAY', 'WEEKEND', 'HOLIDAY_OT'] as const;

export type TemplateDayKind = (typeof DAY_KINDS)[number];

// color is left out when the candidate does not carry it, so a create falls
// back to the column default.
export type TemplateWriteData = {
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  dayKind: TemplateDayKind;
  headcount: number;
  isRequired: boolean;
  isActive: boolean;
  fixedMemberIds: string[];
  allowedMemberIds: string[];
  minHours: number | null;
  maxHours: number | null;
  color?: string | null;
};

export type TemplateValidation =
  | { ok: true; data: TemplateWriteData }
  | { ok: false; error: string; values?: Record<string, number> };

const isDayKind = (value: unknown): value is TemplateDayKind =>
  DAY_KINDS.some((dayKind) => dayKind === value);

const isWholeNumberAtLeastOne = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

// RAW_JSON columns carry no database default, so null and undefined are an
// empty list.
const readMemberIdList = (value: unknown): string[] | null =>
  value === null || value === undefined
    ? []
    : isStringArray(value)
      ? value
      : null;

const readText = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

// Validates a complete candidate: the route merges a partial update over the
// stored row first, so every rule here sees the template as it would be saved.
export const validateTemplateInput = (
  candidate: Record<string, unknown>,
): TemplateValidation => {
  const name = readText(candidate.name);
  const code = readText(candidate.code);

  if (name.length === 0) {
    return { ok: false, error: 'Template name is required.' };
  }

  if (code.length === 0) {
    return { ok: false, error: 'Template code is required.' };
  }

  const startMinutes = readMinutesOfDay(candidate.startTime, {
    allowEndOfDay: false,
  });
  const endMinutes = readMinutesOfDay(candidate.endTime, {
    allowEndOfDay: true,
  });

  if (startMinutes === null) {
    return { ok: false, error: 'Start time must be HH:mm.' };
  }

  if (endMinutes === null) {
    return { ok: false, error: 'End time must be HH:mm (24:00 allowed).' };
  }

  const startTime = candidate.startTime as string;
  const endTime = candidate.endTime as string;
  const lengthMinutes = getScheduledMinutes(startTime, endTime);

  // 00:00 and 24:00 are the same clock minute; a full-day template is not a
  // shift.
  if (startMinutes % 1440 === endMinutes % 1440) {
    return { ok: false, error: 'Start and end time must differ.' };
  }

  if (!isDayKind(candidate.dayKind)) {
    return {
      ok: false,
      error: 'Day kind must be WEEKDAY, WEEKEND or HOLIDAY_OT.',
    };
  }

  const headcount = candidate.headcount ?? 1;

  if (!isWholeNumberAtLeastOne(headcount)) {
    return {
      ok: false,
      error: 'Headcount must be a whole number of at least 1.',
    };
  }

  const isRequired = candidate.isRequired ?? true;
  const isActive = candidate.isActive ?? true;

  if (typeof isRequired !== 'boolean') {
    return { ok: false, error: 'Required must be true or false.' };
  }

  if (typeof isActive !== 'boolean') {
    return { ok: false, error: 'Active must be true or false.' };
  }

  const fixedMemberIds = readMemberIdList(candidate.fixedMemberIds);
  const allowedMemberIds = readMemberIdList(candidate.allowedMemberIds);

  if (fixedMemberIds === null || allowedMemberIds === null) {
    return {
      ok: false,
      error: 'Fixed and allowed members must be arrays of member ids.',
    };
  }

  if (candidate.dayKind !== 'WEEKDAY' && fixedMemberIds.length > 0) {
    return {
      ok: false,
      error: 'Fixed members apply to weekday templates only.',
    };
  }

  const minHours = candidate.minHours ?? null;
  const maxHours = candidate.maxHours ?? null;

  if ((minHours === null) !== (maxHours === null)) {
    return {
      ok: false,
      error: 'Set both minimum and maximum hours, or neither.',
    };
  }

  if (minHours !== null && maxHours !== null) {
    if (
      !isWholeNumberAtLeastOne(minHours) ||
      !isWholeNumberAtLeastOne(maxHours)
    ) {
      return {
        ok: false,
        error: 'Minimum and maximum hours must be whole numbers of at least 1.',
      };
    }

    if (minHours > maxHours) {
      return {
        ok: false,
        error: 'Minimum hours cannot exceed maximum hours.',
      };
    }

    if (maxHours * 60 > lengthMinutes) {
      return {
        ok: false,
        error:
          'Maximum hours cannot be more than the template length ({hours} hours).',
        values: { hours: lengthMinutes / 60 },
      };
    }
  }

  const { color } = candidate;

  // Any text: templates from the old system carry free-form colors, and a
  // strict pattern would block editing them.
  if (color !== undefined && color !== null && typeof color !== 'string') {
    return { ok: false, error: 'Color must be text.' };
  }

  return {
    ok: true,
    data: {
      name,
      code,
      startTime,
      endTime,
      dayKind: candidate.dayKind,
      headcount,
      isRequired,
      isActive,
      fixedMemberIds,
      allowedMemberIds,
      minHours: minHours as number | null,
      maxHours: maxHours as number | null,
      ...(color === undefined ? {} : { color }),
    },
  };
};

// The route sends the count as the message's {count} value.
export const validateTemplateDelete = ({
  futureActiveShiftCount,
}: {
  futureActiveShiftCount: number;
}): { ok: true } | { ok: false; error: string } =>
  futureActiveShiftCount > 0
    ? {
        ok: false,
        error: 'Cannot delete: {count} shifts still use this template.',
      }
    : { ok: true };
