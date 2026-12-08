import { type DesiredSlot } from '../../../../types/desired-slot';
import {
  type RegistrationOverview,
  type RegistrationOverviewRow,
  type RegistrationOverviewTemplate,
} from '../../../../types/registration-overview';
import { addHoursToTime } from '../../../../utils/add-hours-to-time.util';
import {
  buildRowSlotKey,
  buildSlotKey,
  isVariableLengthTemplate,
  readRowMinutes,
} from '../../../../utils/registration-rows.util';
import {
  computeShiftInstants,
  minutesBetween,
} from '../../../../utils/shift-instant.util';

const MINUTES_PER_HOUR = 60;

// One slot the member holds or wants; `hours` is set on a variable-length
// template (the extra night) only.
export type RegistrationPick = {
  templateId: string;
  date: string;
  hours: number | null;
};

export type RegistrationPicks = Readonly<Record<string, RegistrationPick>>;

export const readTemplatesById = (
  templates: RegistrationOverviewTemplate[],
): Map<string, RegistrationOverviewTemplate> =>
  new Map(templates.map((template) => [template.id, template]));

// The first saved row of each slot the member may change, by slot key.
export const readSavedRowsByKey = (
  myRows: RegistrationOverviewRow[],
): Map<string, RegistrationOverviewRow> => {
  const savedRowsByKey = new Map<string, RegistrationOverviewRow>();

  for (const row of myRows) {
    const key = buildRowSlotKey(row);

    if (
      row.kind === 'EDITABLE' &&
      row.shiftTemplateId !== null &&
      !savedRowsByKey.has(key)
    ) {
      savedRowsByKey.set(key, row);
    }
  }

  return savedRowsByKey;
};

export const buildInitialPicks = (
  overview: Pick<RegistrationOverview, 'myRows' | 'templates'>,
): RegistrationPicks => {
  const templatesById = readTemplatesById(overview.templates);
  const picks: Record<string, RegistrationPick> = {};

  for (const [key, row] of readSavedRowsByKey(overview.myRows)) {
    const template = templatesById.get(row.shiftTemplateId ?? '');

    picks[key] = {
      templateId: row.shiftTemplateId ?? '',
      date: row.date,
      hours:
        template !== undefined && isVariableLengthTemplate(template)
          ? readRowMinutes(row) / MINUTES_PER_HOUR
          : null,
    };
  }

  return picks;
};

export const addPick = (
  picks: RegistrationPicks,
  pick: RegistrationPick,
): RegistrationPicks => ({
  ...picks,
  [buildSlotKey(pick.templateId, pick.date)]: pick,
});

export const removePick = (
  picks: RegistrationPicks,
  key: string,
): RegistrationPicks =>
  Object.fromEntries(
    Object.entries(picks).filter(([pickKey]) => pickKey !== key),
  );

export const setPickHours = (
  picks: RegistrationPicks,
  key: string,
  hours: number,
): RegistrationPicks => {
  const pick = picks[key];

  return pick === undefined ? picks : { ...picks, [key]: { ...pick, hours } };
};

// The save rewrites the week to match `slots`, so the fixed rows go back as
// they are; carried rows are never part of a registration.
export const buildDesiredSlots = (
  overview: Pick<RegistrationOverview, 'myRows'>,
  picks: RegistrationPicks,
): DesiredSlot[] => {
  const fixedSlots = new Map<string, DesiredSlot>();

  for (const row of overview.myRows) {
    if (row.kind === 'FIXED' && row.shiftTemplateId !== null) {
      fixedSlots.set(buildRowSlotKey(row), {
        templateId: row.shiftTemplateId,
        date: row.date,
      });
    }
  }

  return [
    ...fixedSlots.values(),
    ...Object.values(picks).map((pick) =>
      pick.hours === null
        ? { templateId: pick.templateId, date: pick.date }
        : { templateId: pick.templateId, date: pick.date, hours: pick.hours },
    ),
  ];
};

export const readTemplateMinutes = (
  template: Pick<RegistrationOverviewTemplate, 'startTime' | 'endTime'>,
  date: string,
  hours: number | null = null,
): number => {
  const { startsAt, endsAt } = computeShiftInstants({
    date,
    startTime: template.startTime,
    endTime:
      hours === null
        ? template.endTime
        : addHoursToTime(template.startTime, hours),
  });

  return minutesBetween(startsAt, endsAt);
};

// Minutes a pick would hold, the way the validator projects it.
export const readPickMinutes = ({
  pick,
  template,
  savedRow,
}: {
  pick: RegistrationPick;
  template: RegistrationOverviewTemplate | undefined;
  savedRow: RegistrationOverviewRow | undefined;
}): number => {
  if (pick.hours !== null) {
    return pick.hours * MINUTES_PER_HOUR;
  }

  if (savedRow !== undefined) {
    return readRowMinutes(savedRow);
  }

  return template === undefined ? 0 : readTemplateMinutes(template, pick.date);
};
