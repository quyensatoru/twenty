import { type FormMessage } from '../../../../types/form-message';
import { type SpecialDayRow } from '../../../../types/special-day-row';
import { isRealIsoDate } from '../../../../utils/is-real-iso-date.util';

export type HolidayMultiplier = '1.5' | '2';

export type HolidayForm = {
  date: string;
  name: string;
  multiplier: HolidayMultiplier;
  isActive: boolean;
};

export type HolidayPayload = {
  id?: string;
  date: string;
  name: string;
  multiplier: number;
  isActive: boolean;
};

export type HolidayPayloadResult =
  | { ok: true; payload: HolidayPayload }
  | { ok: false; error: FormMessage };

export const buildHolidayForm = (
  holiday: SpecialDayRow | null,
): HolidayForm => ({
  date: holiday?.date ?? '',
  name: holiday?.name ?? '',
  multiplier: holiday?.multiplier === 1.5 ? '1.5' : '2',
  isActive: holiday?.isActive ?? true,
});

export const readHolidayPayload = (
  form: HolidayForm,
  holidayId: string | null,
): HolidayPayloadResult => {
  const name = form.name.trim();

  if (!isRealIsoDate(form.date)) {
    return {
      ok: false,
      error: { message: 'Date must be a real day, as YYYY-MM-DD.' },
    };
  }

  if (name.length === 0) {
    return { ok: false, error: { message: 'Holiday name is required.' } };
  }

  return {
    ok: true,
    payload: {
      ...(holidayId === null ? {} : { id: holidayId }),
      date: form.date,
      name,
      multiplier: Number(form.multiplier),
      isActive: form.isActive,
    },
  };
};

// '2026-09-01' -> '01/09/2026'
const formatFullDate = (isoDate: string): string => {
  const [year, month, day] = isoDate.split('-');

  return `${day}/${month}/${year}`;
};

// A yearly row from the old system has a month and day but no date.
export const formatHolidayDate = (
  holiday: SpecialDayRow,
): { kind: 'DATE'; text: string } | { kind: 'YEARLY'; text: string } =>
  holiday.date !== null
    ? { kind: 'DATE', text: formatFullDate(holiday.date) }
    : {
        kind: 'YEARLY',
        text: `${String(holiday.day ?? 0).padStart(2, '0')}/${String(holiday.month ?? 0).padStart(2, '0')}`,
      };

// Dated rows by date, yearly rows after them, switched-off rows last.
export const sortHolidays = (holidays: SpecialDayRow[]): SpecialDayRow[] =>
  [...holidays].sort(
    (left, right) =>
      Number(right.isActive) - Number(left.isActive) ||
      Number(left.date === null) - Number(right.date === null) ||
      (left.date ?? '').localeCompare(right.date ?? '') ||
      (left.month ?? 0) - (right.month ?? 0) ||
      (left.day ?? 0) - (right.day ?? 0),
  );
