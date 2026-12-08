import { WEEK_DAY_INDEXES_BY_DAY_KIND } from '../constants/week-day-indexes-by-day-kind';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftTemplateRow } from '../types/shift-template-row';
import { type SegmentRow } from './build-open-segments.util';
import {
  type RateSpecialDay,
  resolveRateMultiplier,
} from './resolve-rate-multiplier.util';
import { addDaysToIsoDate } from './shift-calendar.util';
import { computeShiftInstants } from './shift-instant.util';
import { countSlotSeats } from './slot-seats.util';

const EMPTY_SEAT_ID_PREFIX = 'empty-seat|';

export type EmptySeat = {
  shiftTemplateId: string;
  date: string;
  seatIndex: number;
};

type EmptySeatTemplate = Pick<
  ShiftTemplateRow,
  | 'id'
  | 'name'
  | 'code'
  | 'startTime'
  | 'endTime'
  | 'dayKind'
  | 'isActive'
  | 'isRequired'
  | 'headcount'
>;

// The generationKey prefix of the seat rows a claim opens on one slot.
export const buildEmptySeatKeyPrefix = ({
  shiftTemplateId,
  date,
}: Pick<EmptySeat, 'shiftTemplateId' | 'date'>): string =>
  `${EMPTY_SEAT_ID_PREFIX}${shiftTemplateId}|${date}|`;

export const buildEmptySeatId = (seat: EmptySeat): string =>
  `${buildEmptySeatKeyPrefix(seat)}${seat.seatIndex}`;

export const parseEmptySeatId = (id: string): EmptySeat | null => {
  if (!id.startsWith(EMPTY_SEAT_ID_PREFIX)) {
    return null;
  }

  const [shiftTemplateId, date, seatIndexText, ...rest] = id
    .slice(EMPTY_SEAT_ID_PREFIX.length)
    .split('|');
  const seatIndex = Number(seatIndexText);

  if (
    rest.length > 0 ||
    !shiftTemplateId ||
    !date ||
    !Number.isInteger(seatIndex) ||
    seatIndex < 0
  ) {
    return null;
  }

  return { shiftTemplateId, date, seatIndex };
};

// Required seats of the week that no row accounts for, as unsaved OPEN rows
// a CS can claim ("Nhận ca trống"); the claim writes the row first. Seats of
// one slot are interchangeable: the index only tells the listed ones apart,
// and the claim route picks the row's key itself (open-empty-seat).
export const listEmptySeatRows = ({
  weekStart,
  templates,
  rows,
  holidays,
  now,
}: {
  weekStart: string;
  templates: EmptySeatTemplate[];
  rows: SegmentRow[];
  holidays: RateSpecialDay[];
  now: Date;
}): ShiftRow[] =>
  templates.flatMap((template) => {
    const dayIndexes = WEEK_DAY_INDEXES_BY_DAY_KIND[template.dayKind ?? ''];

    if (!template.isActive || !template.isRequired || !dayIndexes) {
      return [];
    }

    return dayIndexes.flatMap((dayIndex) => {
      const date = addDaysToIsoDate(weekStart, dayIndex);
      const instants = computeShiftInstants({
        date,
        startTime: template.startTime,
        endTime: template.endTime,
      });

      if (Date.parse(instants.startsAt) <= now.getTime()) {
        return [];
      }

      const slotRows = rows.filter(
        (row) => row.shiftTemplateId === template.id && row.date === date,
      );
      const missingCount = template.headcount - countSlotSeats(slotRows);
      const rateMultiplier = resolveRateMultiplier(holidays, date);

      return Array.from(
        { length: Math.max(0, missingCount) },
        (_unused, offset): ShiftRow => ({
          id: buildEmptySeatId({
            shiftTemplateId: template.id,
            date,
            seatIndex: offset,
          }),
          name: `${template.code} ${date}`,
          date,
          status: 'OPEN',
          templateCode: template.code,
          templateName: template.name,
          startTime: template.startTime,
          endTime: template.endTime,
          checkInAt: null,
          checkOutAt: null,
          checkInLateMinutes: null,
          workingMinutes: null,
          rateMultiplier: rateMultiplier > 1 ? rateMultiplier : null,
          handoverNote: null,
          cancelReason: null,
          cancelCategory: null,
          cancelledAt: null,
          memberId: null,
          shiftTemplateId: template.id,
          ...instants,
          source: 'TAKEOVER',
          attendanceSource: null,
          needsCover: false,
          requestId: null,
          originShiftId: null,
          savedAt: null,
          cancelledById: null,
          cancelledViaRequest: false,
          isLateCancel: false,
          previousStartTime: null,
          previousEndTime: null,
          cancelSeenAt: null,
          isManuallyEdited: false,
          crispNotesConfirmed: false,
          autoClosedAt: null,
        }),
      );
    });
  });

// The row a claim on an empty seat writes before the claim itself.
export const buildEmptySeatDraft = (
  seat: ShiftRow,
  now: Date,
  generationKey: string,
) => ({
  name: seat.name,
  date: seat.date,
  memberId: null,
  shiftTemplateId: seat.shiftTemplateId,
  templateCode: seat.templateCode,
  templateName: seat.templateName,
  startTime: seat.startTime,
  endTime: seat.endTime,
  startsAt: seat.startsAt,
  endsAt: seat.endsAt,
  status: 'OPEN',
  source: 'TAKEOVER',
  rateMultiplier: seat.rateMultiplier,
  savedAt: now.toISOString(),
  generationKey,
});
