import { type SpecialDayRow } from '../types/special-day-row';
import { addHoursToTime } from './add-hours-to-time.util';
import { type RegistrationTemplate } from './registration-rows.util';
import { resolveRateMultiplier } from './resolve-rate-multiplier.util';
import { computeShiftInstants } from './shift-instant.util';

type HolidayForRate = Pick<
  SpecialDayRow,
  'kind' | 'month' | 'day' | 'date' | 'multiplier'
>;

// The row for a slot the member just registered. `hours` is only set for a
// variable-length template; the segment then starts at the template's start.
export const buildRegistrationShift = ({
  template,
  date,
  hours,
  memberId,
  source,
  holidays,
  now,
}: {
  template: RegistrationTemplate;
  date: string;
  hours: number | undefined;
  memberId: string;
  source: 'SELF' | 'MANAGER';
  holidays: HolidayForRate[];
  now: Date;
}) => {
  const endTime =
    hours === undefined
      ? template.endTime
      : addHoursToTime(template.startTime, hours);
  const rateMultiplier = resolveRateMultiplier(holidays, date);

  return {
    name: `${template.code} ${date}`,
    date,
    memberId,
    shiftTemplateId: template.id,
    templateCode: template.code,
    templateName: template.name,
    startTime: template.startTime,
    endTime,
    ...computeShiftInstants({
      date,
      startTime: template.startTime,
      endTime,
    }),
    status: 'UPCOMING',
    source,
    rateMultiplier: rateMultiplier > 1 ? rateMultiplier : null,
    savedAt: now.toISOString(),
  };
};

// The end of a saved variable-length row after its hours change.
export const buildResizedSegment = ({
  date,
  startTime,
  hours,
}: {
  date: string;
  startTime: string;
  hours: number;
}): { endTime: string; endsAt: string } => {
  const endTime = addHoursToTime(startTime, hours);

  return {
    endTime,
    endsAt: computeShiftInstants({ date, startTime, endTime }).endsAt,
  };
};
