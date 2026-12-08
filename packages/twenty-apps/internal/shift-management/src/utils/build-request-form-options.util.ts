import {
  type RequestFormOptions,
  type RequestFormShift,
} from '../types/requests-overview';
import { type ShiftRow } from '../types/shift-row';
import { type ShiftSettings } from '../types/shift-settings';
import { summarizeMyWeek } from './my-shift-state.util';
import { isActiveAssignment, readRowMinutes } from './registration-rows.util';
import { getWeekStart } from './shift-week-window.util';
import { isStartedWithoutCheckIn } from './validate-request-create.util';

// The attendance a fix can be asked for: a shift that ran and was settled.
const FIXABLE_STATUSES = ['COMPLETED', 'AUTO_CLOSED', 'ABSENT'];

type TimedRow = ShiftRow & { startsAt: string; endsAt: string };

const hasInstants = (row: ShiftRow): row is TimedRow =>
  row.startsAt !== null && row.endsAt !== null;

const isUpcoming = (row: TimedRow, now: Date): boolean =>
  isActiveAssignment(row) &&
  row.status === 'UPCOMING' &&
  Date.parse(row.startsAt) > now.getTime();

const byStart = (left: TimedRow, right: TimedRow): number =>
  Date.parse(left.startsAt) - Date.parse(right.startsAt) ||
  left.id.localeCompare(right.id);

const toFormShift = (
  row: TimedRow,
  memberNameById: ReadonlyMap<string, string | null>,
): RequestFormShift => ({
  id: row.id,
  date: row.date,
  status: row.status,
  templateName: row.templateName,
  templateCode: row.templateCode,
  startTime: row.startTime,
  endTime: row.endTime,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  minutes: readRowMinutes(row),
  needsCover: row.needsCover,
  checkInAt: row.checkInAt,
  checkOutAt: row.checkOutAt,
  memberId: row.memberId,
  memberName:
    row.memberId === null ? null : (memberNameById.get(row.memberId) ?? null),
});

// What "+ Tạo đơn" offers the caller. `rows` must hold every own row of the
// weeks of the listed upcoming shifts, so the hours left after a leave are
// the ones My shift shows for that week (spec 6.1).
export const buildRequestFormOptions = ({
  rows,
  callerId,
  now,
  pastFromDate,
  memberNameById,
  settings,
}: {
  rows: ShiftRow[];
  callerId: string;
  now: Date;
  pastFromDate: string;
  memberNameById: ReadonlyMap<string, string | null>;
  settings: Pick<ShiftSettings, 'minWeeklyHours' | 'uncoveredDeadlineHours'>;
}): RequestFormOptions => {
  const ownRows = rows.filter((row) => row.memberId === callerId);
  const timedRows = rows.filter(hasInstants);
  const toLeaveShift = (row: TimedRow) => ({
    ...toFormShift(row, memberNameById),
    weekMinutesAfterLeave: summarizeMyWeek({
      rows: ownRows.filter((other) => other.id !== row.id),
      weekStart: getWeekStart(row.date),
      minWeeklyHours: settings.minWeeklyHours,
    }).registeredMinutes,
  });

  return {
    upcomingShifts: timedRows
      .filter((row) => row.memberId === callerId && isUpcoming(row, now))
      .sort(byStart)
      .map(toLeaveShift),
    lateShifts: timedRows
      .filter(
        (row) =>
          row.memberId === callerId &&
          isActiveAssignment(row) &&
          isStartedWithoutCheckIn(row, now),
      )
      .sort(byStart)
      .map(toLeaveShift),
    pastShifts: timedRows
      .filter(
        (row) =>
          row.memberId === callerId &&
          row.date >= pastFromDate &&
          FIXABLE_STATUSES.includes(row.status) &&
          Date.parse(row.startsAt) <= now.getTime(),
      )
      .sort((left, right) => byStart(right, left))
      .map((row) => toFormShift(row, memberNameById)),
    teamShifts: timedRows
      .filter(
        (row) =>
          row.memberId !== null &&
          row.memberId !== callerId &&
          isUpcoming(row, now),
      )
      .sort(byStart)
      .map((row) => toFormShift(row, memberNameById)),
    minWeeklyMinutes: settings.minWeeklyHours * 60,
    uncoveredDeadlineHours: settings.uncoveredDeadlineHours,
  };
};
