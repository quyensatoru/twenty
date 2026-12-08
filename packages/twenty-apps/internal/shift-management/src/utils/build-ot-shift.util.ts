import { type ShiftTemplateRow } from '../types/shift-template-row';
import { type SpecialDayRow } from '../types/special-day-row';
import { resolveRateMultiplier } from './resolve-rate-multiplier.util';

type HolidayForRate = Pick<
  SpecialDayRow,
  'kind' | 'month' | 'day' | 'date' | 'multiplier'
>;

const OT_CODE = 'OT';

// The row a manager plans as OT. Without a template it is coded "OT", which
// is also what `!shift checkin OT` matches.
export const buildOtShift = ({
  template,
  memberId,
  date,
  startTime,
  endTime,
  startsAt,
  endsAt,
  holidays,
  now,
}: {
  template: Pick<ShiftTemplateRow, 'id' | 'code' | 'name'> | null;
  memberId: string;
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  holidays: HolidayForRate[];
  now: Date;
}) => {
  const rateMultiplier = resolveRateMultiplier(holidays, date);
  const code = template?.code ?? OT_CODE;

  return {
    name: `${code} ${date}`,
    date,
    memberId,
    shiftTemplateId: template?.id ?? null,
    templateCode: code,
    templateName: template?.name ?? OT_CODE,
    startTime,
    endTime,
    startsAt,
    endsAt,
    status: 'UPCOMING',
    source: 'OT',
    rateMultiplier: rateMultiplier > 1 ? rateMultiplier : null,
    savedAt: now.toISOString(),
  };
};
