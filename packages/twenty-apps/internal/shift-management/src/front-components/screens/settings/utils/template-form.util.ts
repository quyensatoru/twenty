import { type FormMessage } from '../../../../types/form-message';
import { type SettingsTemplate } from '../../../../types/settings-overview';
import { readMinutesOfDay } from '../../../../utils/read-minutes-of-day.util';
import { getScheduledMinutes } from '../../../../utils/shift-time.util';
import { type TemplateDayKind } from '../../../../utils/validate-template-change.util';

export type TemplateForm = {
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  dayKind: TemplateDayKind;
  headcount: string;
  isRequired: boolean;
  isActive: boolean;
  fixedMemberIds: string[];
  allowedMemberIds: string[];
  isVariableLength: boolean;
  minHours: string;
  maxHours: string;
};

export type TemplatePayload = {
  id?: string;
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
};

export type TemplatePayloadResult =
  | { ok: true; payload: TemplatePayload }
  | { ok: false; error: FormMessage };

const isTemplateDayKind = (value: unknown): value is TemplateDayKind =>
  value === 'WEEKDAY' || value === 'WEEKEND' || value === 'HOLIDAY_OT';

const isDefinedNumber = (value: number | null | undefined): value is number =>
  typeof value === 'number';

const readWholeNumberAtLeastOne = (value: string): number | null => {
  const text = value.trim();

  return /^\d+$/.test(text) && Number(text) >= 1 ? Number(text) : null;
};

export const buildTemplateForm = (
  template: SettingsTemplate | null,
): TemplateForm => ({
  name: template?.name ?? '',
  code: template?.code ?? '',
  startTime: template?.startTime ?? '',
  endTime: template?.endTime ?? '',
  dayKind: isTemplateDayKind(template?.dayKind) ? template.dayKind : 'WEEKDAY',
  headcount: String(template?.headcount ?? 1),
  isRequired: template?.isRequired ?? true,
  isActive: template?.isActive ?? true,
  fixedMemberIds: template?.fixedMemberIds ?? [],
  allowedMemberIds: template?.allowedMemberIds ?? [],
  isVariableLength:
    isDefinedNumber(template?.minHours) && isDefinedNumber(template?.maxHours),
  minHours: isDefinedNumber(template?.minHours)
    ? String(template.minHours)
    : '',
  maxHours: isDefinedNumber(template?.maxHours)
    ? String(template.maxHours)
    : '',
});

// Mirrors validateTemplateInput so a mistake shows before the round trip; the
// route still decides. Messages reuse the route's own where they mean the same.
export const readTemplatePayload = (
  form: TemplateForm,
  templateId: string | null,
): TemplatePayloadResult => {
  const name = form.name.trim();
  const code = form.code.trim();
  const startTime = form.startTime.trim();
  const endTime = form.endTime.trim();

  if (name.length === 0) {
    return { ok: false, error: { message: 'Template name is required.' } };
  }

  if (code.length === 0) {
    return { ok: false, error: { message: 'Template code is required.' } };
  }

  const startMinutes = readMinutesOfDay(startTime, { allowEndOfDay: false });
  const endMinutes = readMinutesOfDay(endTime, { allowEndOfDay: true });

  if (startMinutes === null) {
    return { ok: false, error: { message: 'Start time must be HH:mm.' } };
  }

  if (endMinutes === null) {
    return {
      ok: false,
      error: { message: 'End time must be HH:mm (24:00 allowed).' },
    };
  }

  if (startMinutes % 1440 === endMinutes % 1440) {
    return {
      ok: false,
      error: { message: 'Start and end time must differ.' },
    };
  }

  const headcount = readWholeNumberAtLeastOne(form.headcount);

  if (headcount === null) {
    return {
      ok: false,
      error: { message: 'Headcount must be a whole number of at least 1.' },
    };
  }

  let minHours: number | null = null;
  let maxHours: number | null = null;

  if (form.isVariableLength) {
    minHours = readWholeNumberAtLeastOne(form.minHours);
    maxHours = readWholeNumberAtLeastOne(form.maxHours);

    if (minHours === null || maxHours === null) {
      return {
        ok: false,
        error: {
          message:
            'Minimum and maximum hours must be whole numbers of at least 1.',
        },
      };
    }

    if (minHours > maxHours) {
      return {
        ok: false,
        error: { message: 'Minimum hours cannot exceed maximum hours.' },
      };
    }

    const lengthMinutes = getScheduledMinutes(startTime, endTime);

    if (maxHours * 60 > lengthMinutes) {
      return {
        ok: false,
        error: {
          message:
            'Maximum hours cannot be more than the template length ({hours} hours).',
          values: { hours: lengthMinutes / 60 },
        },
      };
    }
  }

  return {
    ok: true,
    payload: {
      ...(templateId === null ? {} : { id: templateId }),
      name,
      code,
      startTime,
      endTime,
      dayKind: form.dayKind,
      headcount,
      isRequired: form.isRequired,
      isActive: form.isActive,
      fixedMemberIds: form.dayKind === 'WEEKDAY' ? form.fixedMemberIds : [],
      allowedMemberIds: form.allowedMemberIds,
      minHours,
      maxHours,
    },
  };
};

export const toggleMemberId = (
  memberIds: string[],
  memberId: string,
): string[] =>
  memberIds.includes(memberId)
    ? memberIds.filter((candidate) => candidate !== memberId)
    : [...memberIds, memberId];
