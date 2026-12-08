import {
  isVariableLengthTemplate,
  type RegistrationTemplate,
} from './registration-rows.util';

export type ManualSegmentHours =
  | { ok: true; hours: number | undefined }
  | {
      ok: false;
      error: string;
      values: Record<string, string | number>;
    };

// Only a variable-length template takes hours (the segment starts at the
// template's start and lasts that many whole hours); without them it runs the
// template's whole window, like a fixed one.
export const readManualSegmentHours = ({
  template,
  date,
  hours,
}: {
  template: RegistrationTemplate;
  date: string;
  hours: number | undefined;
}): ManualSegmentHours => {
  if (hours === undefined) {
    return { ok: true, hours };
  }

  if (!isVariableLengthTemplate(template)) {
    return {
      ok: false,
      error: '{template} on {date} has a fixed length.',
      values: { template: template.code, date },
    };
  }

  const minimumHours = template.minHours ?? 0;
  const maximumHours = template.maxHours ?? 0;

  if (
    !Number.isInteger(hours) ||
    hours < minimumHours ||
    hours > maximumHours
  ) {
    return {
      ok: false,
      error:
        'Hours for {template} on {date} must be a whole number from {minimumHours} to {maximumHours}.',
      values: { template: template.code, date, minimumHours, maximumHours },
    };
  }

  return { ok: true, hours };
};
