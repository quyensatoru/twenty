import { type CrispResponseWaitRow } from '../types/crisp-response-wait-row';
import { type CrispShiftRow } from '../types/crisp-shift-row';
import { buildCrispConversationUrl } from './build-crisp-conversation-url.util';
import { minutesBetween } from './shift-instant.util';
import { getTodayIct } from './shift-time.util';

const NON_ATTRIBUTED_STATUSES = ['CANCELLED', 'OPEN', 'UNFILLED'];
// Spec 7.2: a cell turns orange past this share of slow replies.
const ORANGE_SLOW_SHARE = 0.1;

export type CrispOverviewPerson = { memberId: string; name: string | null };

export type CrispOverviewShift = Pick<
  CrispShiftRow,
  'id' | 'date' | 'memberId' | 'templateName' | 'startTime' | 'endTime'
>;

export type CrispWaitView = {
  id: string;
  appName: string | null;
  shopDomain: string | null;
  customerMessageAt: string | null;
  endedAt: string | null;
  endedBy: string | null;
  waitMinutes: number | null;
  level: string;
  isOutsideShift: boolean;
  members: CrispOverviewPerson[];
  shifts: CrispOverviewShift[];
  crispUrl: string | null;
};

export type CrispCellTone = 'NORMAL' | 'ORANGE' | 'RED';

type WaitCounts = {
  waitCount: number;
  slowCount: number;
  verySlowCount: number;
};

const roundOneDecimal = (value: number): number => Math.round(value * 10) / 10;

const toPercent = (part: number, total: number): number | null =>
  total === 0 ? null : roundOneDecimal((part / total) * 100);

const readMedian = (values: number[]): number | null => {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 1
    ? sorted[middle]
    : roundOneDecimal((sorted[middle - 1] + sorted[middle]) / 2);
};

const isAnswered = (
  wait: CrispResponseWaitRow,
): wait is CrispResponseWaitRow & { waitMinutes: number } =>
  wait.endedBy === 'REPLY' && wait.waitMinutes !== null;

const countLevels = (waits: CrispResponseWaitRow[]): WaitCounts => ({
  waitCount: waits.length,
  slowCount: waits.filter((wait) => wait.level === 'SLOW').length,
  verySlowCount: waits.filter((wait) => wait.level === 'VERY_SLOW').length,
});

// "Trong 5 phút" is the share of replies at level OK: the level is decided on
// exact time, the stored minutes are truncated.
const summarizeReplies = (waits: CrispResponseWaitRow[]) => {
  const answered = waits.filter(isAnswered);

  return {
    answeredCount: answered.length,
    medianWaitMinutes: readMedian(answered.map((wait) => wait.waitMinutes)),
    withinSlowPercent: toPercent(
      answered.filter((wait) => wait.level === 'OK').length,
      answered.length,
    ),
  };
};

const readCellTone = ({
  waitCount,
  slowCount,
  verySlowCount,
}: WaitCounts): CrispCellTone => {
  if (verySlowCount > 0) {
    return 'RED';
  }

  return waitCount > 0 && slowCount / waitCount > ORANGE_SLOW_SHARE
    ? 'ORANGE'
    : 'NORMAL';
};

const isAttributedShift = (
  shift: CrispShiftRow,
): shift is CrispShiftRow & {
  memberId: string;
} => shift.memberId !== null && !NON_ATTRIBUTED_STATUSES.includes(shift.status);

export const toCrispWaitView = ({
  wait,
  shiftById,
  memberNameById,
}: {
  wait: CrispResponseWaitRow;
  shiftById: Map<string, CrispShiftRow>;
  memberNameById: Map<string, string | null>;
}): CrispWaitView => ({
  id: wait.id,
  appName: wait.appName,
  shopDomain: wait.shopDomain,
  customerMessageAt: wait.customerMessageAt,
  endedAt: wait.endedAt,
  endedBy: wait.endedBy,
  waitMinutes: wait.waitMinutes,
  level: wait.level,
  isOutsideShift: wait.isOutsideShift,
  members: (wait.memberIds ?? []).map((memberId) => ({
    memberId,
    name: memberNameById.get(memberId) ?? null,
  })),
  shifts: (wait.shiftIds ?? []).flatMap((shiftId) => {
    const shift = shiftById.get(shiftId);

    return shift === undefined
      ? []
      : [
          {
            id: shift.id,
            date: shift.date,
            memberId: shift.memberId,
            templateName: shift.templateName,
            startTime: shift.startTime,
            endTime: shift.endTime,
          },
        ];
  }),
  crispUrl: buildCrispConversationUrl(wait),
});

export type CrispWaitingCustomer = CrispWaitView & { waitedMinutes: number };

// An outside-shift wait is nobody's and never alerts, so it is left out.
export const buildWaitingCustomers = ({
  waitingNow,
  shiftById,
  memberNameById,
  now,
}: {
  waitingNow: CrispResponseWaitRow[];
  shiftById: Map<string, CrispShiftRow>;
  memberNameById: Map<string, string | null>;
  now: Date;
}): CrispWaitingCustomer[] =>
  waitingNow
    .filter(
      (wait) =>
        wait.ignoredAt === null &&
        !wait.isOutsideShift &&
        wait.customerMessageAt !== null,
    )
    .map((wait) => ({
      ...toCrispWaitView({ wait, shiftById, memberNameById }),
      waitedMinutes: Math.max(
        0,
        minutesBetween(wait.customerMessageAt ?? '', now.toISOString()),
      ),
    }))
    .sort((left, right) => right.waitedMinutes - left.waitedMinutes);

// The Crisp screen of one week or month (spec 7.2). A wait a manager excluded
// counts nowhere; an outside-shift wait only in its own list and grid row.
export const buildCrispOverview = ({
  days,
  includeShiftGrid,
  waits,
  waitingNow,
  shifts,
  memberNameById,
  now,
}: {
  // The ICT days of the period: one week, or one month.
  days: string[];
  // The per-shift grid is a week view only.
  includeShiftGrid: boolean;
  waits: CrispResponseWaitRow[];
  waitingNow: CrispResponseWaitRow[];
  // The week's segments plus any segment a listed wait points at.
  shifts: CrispShiftRow[];
  memberNameById: Map<string, string | null>;
  now: Date;
}) => {
  const shiftById = new Map(shifts.map((shift) => [shift.id, shift]));
  const toPerson = (memberId: string): CrispOverviewPerson => ({
    memberId,
    name: memberNameById.get(memberId) ?? null,
  });
  const toView = (wait: CrispResponseWaitRow): CrispWaitView =>
    toCrispWaitView({ wait, shiftById, memberNameById });

  const counted = waits.filter((wait) => wait.ignoredAt === null);
  const inShift = counted.filter((wait) => !wait.isOutsideShift);
  const outsideShift = counted.filter((wait) => wait.isOutsideShift);
  const inShiftCounts = countLevels(inShift);
  const weekShifts = shifts.filter(
    (shift) => isAttributedShift(shift) && days.includes(shift.date),
  );

  const memberIds = [
    ...new Set([
      ...weekShifts.flatMap((shift) =>
        shift.memberId === null ? [] : [shift.memberId],
      ),
      ...inShift.flatMap((wait) => wait.memberIds ?? []),
    ]),
  ];
  const members = memberIds
    .map((memberId) => {
      const memberWaits = inShift.filter((wait) =>
        (wait.memberIds ?? []).includes(memberId),
      );
      const counts = countLevels(memberWaits);

      return {
        ...toPerson(memberId),
        shiftCount: weekShifts.filter((shift) => shift.memberId === memberId)
          .length,
        ...counts,
        okCount: memberWaits.filter((wait) => wait.level === 'OK').length,
        pendingCount: memberWaits.filter((wait) => wait.level === 'PENDING')
          .length,
        ...summarizeReplies(memberWaits),
      };
    })
    .sort((left, right) =>
      (left.name ?? '').localeCompare(right.name ?? '', 'vi'),
    );

  const slotKeys = [
    ...new Set(
      weekShifts.map((shift) => `${shift.startTime}-${shift.endTime}`),
    ),
  ].sort();
  const slots = slotKeys.map((key) => {
    const slotShifts = weekShifts.filter(
      (shift) => `${shift.startTime}-${shift.endTime}` === key,
    );

    return {
      key,
      startTime: slotShifts[0].startTime,
      endTime: slotShifts[0].endTime,
      templateName: slotShifts[0].templateName,
      cells: days.map((date) => {
        const cellShifts = slotShifts.filter((shift) => shift.date === date);
        const cellShiftIds = new Set(cellShifts.map((shift) => shift.id));
        const counts = countLevels(
          inShift.filter((wait) =>
            (wait.shiftIds ?? []).some((shiftId) => cellShiftIds.has(shiftId)),
          ),
        );

        return {
          date,
          shiftIds: [...cellShiftIds],
          members: [
            ...new Set(
              cellShifts.flatMap((shift) =>
                shift.memberId === null ? [] : [shift.memberId],
              ),
            ),
          ].map(toPerson),
          ...counts,
          tone: readCellTone(counts),
        };
      }),
    };
  });
  const outsideShiftByDay = days.map((date) => {
    const counts = countLevels(
      outsideShift.filter(
        (wait) =>
          wait.customerMessageAt !== null &&
          getTodayIct(new Date(wait.customerMessageAt)) === date,
      ),
    );

    return { date, ...counts, tone: readCellTone(counts) };
  });

  const verySlowShiftIds = new Set(
    inShift
      .filter((wait) => wait.level === 'VERY_SLOW')
      .flatMap((wait) => wait.shiftIds ?? []),
  );
  const byNewest = (left: CrispResponseWaitRow, right: CrispResponseWaitRow) =>
    Date.parse(right.customerMessageAt ?? '') -
    Date.parse(left.customerMessageAt ?? '');

  return {
    cards: {
      customerMessageCount: inShiftCounts.waitCount,
      ...summarizeReplies(inShift),
      slowCount: inShiftCounts.slowCount,
      slowPercent: toPercent(inShiftCounts.slowCount, inShiftCounts.waitCount),
      verySlowCount: inShiftCounts.verySlowCount,
      verySlowShiftCount: verySlowShiftIds.size,
      pendingCount: inShift.filter((wait) => wait.level === 'PENDING').length,
      outsideShiftCount: outsideShift.length,
      ignoredCount: waits.length - counted.length,
    },
    members,
    shiftGrid: includeShiftGrid
      ? { days, slots, outsideShift: outsideShiftByDay }
      : null,
    verySlowWaits: inShift
      .filter((wait) => wait.level === 'VERY_SLOW')
      .sort(byNewest)
      .map(toView),
    slowWaits: inShift
      .filter((wait) => wait.level === 'SLOW')
      .sort(byNewest)
      .map(toView),
    outsideShiftWaits: [...outsideShift].sort(byNewest).map(toView),
    waiting: buildWaitingCustomers({
      waitingNow,
      shiftById,
      memberNameById,
      now,
    }),
  };
};
