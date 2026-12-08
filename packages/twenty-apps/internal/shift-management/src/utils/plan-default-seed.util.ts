import {
  DEFAULT_HOLIDAYS,
  type DefaultHoliday,
} from '../constants/default-holidays';
import {
  DEFAULT_TEMPLATES,
  type DefaultTemplate,
} from '../constants/default-templates';

// A template is "there" when its code is. Two defaults share TC-TT-D, so codes
// are matched by count: one existing TC-TT-D covers the first default with that
// code and the second is still planned. A holiday is "there" when its date is.
export const planDefaultSeed = ({
  existingTemplateCodes,
  existingHolidayDates,
  hasSettingRow,
}: {
  existingTemplateCodes: readonly string[];
  existingHolidayDates: readonly string[];
  hasSettingRow: boolean;
}): {
  templates: DefaultTemplate[];
  holidays: DefaultHoliday[];
  createSettingRow: boolean;
} => {
  const unmatchedCountByCode = new Map<string, number>();

  for (const code of existingTemplateCodes) {
    unmatchedCountByCode.set(code, (unmatchedCountByCode.get(code) ?? 0) + 1);
  }

  const templates = DEFAULT_TEMPLATES.filter((template) => {
    const unmatchedCount = unmatchedCountByCode.get(template.code) ?? 0;

    if (unmatchedCount === 0) {
      return true;
    }

    unmatchedCountByCode.set(template.code, unmatchedCount - 1);

    return false;
  });

  const existingDates = new Set(existingHolidayDates);

  return {
    templates,
    holidays: DEFAULT_HOLIDAYS.filter(
      (holiday) => !existingDates.has(holiday.date),
    ),
    createSettingRow: !hasSettingRow,
  };
};
