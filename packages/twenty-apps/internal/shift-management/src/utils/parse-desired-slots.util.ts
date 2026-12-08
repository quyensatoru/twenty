import { type DesiredSlot } from '../types/desired-slot';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const parseDesiredSlots = (
  value: unknown,
): { ok: true; slots: DesiredSlot[] } | { ok: false; error: string } => {
  if (!Array.isArray(value)) {
    return { ok: false, error: 'slots must be a list.' };
  }

  const slots: DesiredSlot[] = [];

  for (const entry of value) {
    const { templateId, date, hours } =
      typeof entry === 'object' && entry !== null
        ? (entry as Record<string, unknown>)
        : ({} as Record<string, unknown>);

    if (
      typeof templateId !== 'string' ||
      templateId.length === 0 ||
      typeof date !== 'string' ||
      !ISO_DATE_PATTERN.test(date)
    ) {
      return { ok: false, error: 'Every slot needs a templateId and a date.' };
    }

    if (hours === undefined || hours === null) {
      slots.push({ templateId, date });
    } else if (typeof hours === 'number' && Number.isFinite(hours)) {
      slots.push({ templateId, date, hours });
    } else {
      return { ok: false, error: 'hours must be a number.' };
    }
  }

  return { ok: true, slots };
};
