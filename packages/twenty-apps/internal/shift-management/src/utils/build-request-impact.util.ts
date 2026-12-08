import {
  type RequestImpact,
  type RequestImpactItem,
} from '../types/requests-overview';
import { type ShiftRequestRow } from '../types/shift-request-row';
import { type ShiftRow } from '../types/shift-row';
import { summarizeMyWeek } from './my-shift-state.util';
import { type RequestDecision } from './plan-request-approval.util';
import { isActiveAssignment } from './registration-rows.util';
import { getWeekStart } from './shift-week-window.util';

type MemberNames = ReadonlyMap<string, string | null>;

const toItem = (
  row: ShiftRow,
  isChanged: boolean,
  memberNameById: MemberNames,
): RequestImpactItem => ({
  key: row.id,
  shiftId: row.id.startsWith('planned-') ? null : row.id,
  date: row.date,
  templateName: row.templateName ?? row.templateCode,
  startTime: row.startTime,
  endTime: row.endTime,
  memberId: row.memberId,
  memberName:
    row.memberId === null ? null : (memberNameById.get(row.memberId) ?? null),
  status: row.status,
  isChanged,
  checkInAt: row.checkInAt,
  checkOutAt: row.checkOutAt,
  workingMinutes: row.workingMinutes,
});

const byStart = (left: ShiftRow, right: ShiftRow): number =>
  (left.startsAt ?? '').localeCompare(right.startsAt ?? '') ||
  (left.memberId ?? '').localeCompare(right.memberId ?? '');

// The rows an approval would write, before and after, with the week hours of
// everyone whose hours move. Read off the approval's own plan, so the column
// never disagrees with what "Duyệt" writes. `rows` must hold the whole week.
export const buildRequestImpact = ({
  request,
  decision,
  rows,
  memberNameById,
  minWeeklyHours,
}: {
  request: Pick<ShiftRequestRow, 'requesterId' | 'substituteMemberId'>;
  decision: RequestDecision;
  rows: ShiftRow[];
  memberNameById: MemberNames;
  minWeeklyHours: number;
}): RequestImpact => {
  const minWeeklyMinutes = minWeeklyHours * 60;

  if (!decision.ok) {
    return {
      before: [],
      after: [],
      hours: [],
      minWeeklyMinutes,
      error: decision.error,
    };
  }

  const patchById = new Map(
    decision.patches
      .filter((patch) => patch.entity === 'shift')
      .map((patch) => [patch.id, patch.data]),
  );
  const createdRows = decision.creates.map(
    (draft, index) =>
      ({
        ...(rows.find((row) => row.id === draft.originShiftId) ?? {}),
        ...draft,
        id: `planned-${index}`,
        checkInAt: null,
        checkOutAt: null,
        checkInLateMinutes: null,
        workingMinutes: null,
        cancelledAt: null,
        cancelledViaRequest: false,
        isLateCancel: false,
        previousStartTime: null,
        previousEndTime: null,
      }) as ShiftRow,
  );
  const memberIds = [
    ...new Set(
      [
        request.requesterId,
        request.substituteMemberId,
        ...rows
          .filter((row) => patchById.has(row.id))
          .map((row) => row.memberId),
        ...createdRows.map((row) => row.memberId),
      ].filter((memberId): memberId is string => memberId !== null),
    ),
  ];
  const touchedDates = new Set(decision.touchedDates);
  const isShown = (row: ShiftRow) =>
    touchedDates.has(row.date) &&
    (patchById.has(row.id) ||
      (row.memberId !== null &&
        memberIds.includes(row.memberId) &&
        isActiveAssignment(row)));
  const applyPatch = (row: ShiftRow): ShiftRow => {
    const patch = patchById.get(row.id);

    return patch === undefined ? row : ({ ...row, ...patch } as ShiftRow);
  };
  const afterRows = [...rows.map(applyPatch), ...createdRows];
  const isVisible = (row: ShiftRow) => row.status !== 'CANCELLED';
  const weekStart = getWeekStart(decision.touchedDates[0] ?? '');
  const readWeekMinutes = (weekRows: ShiftRow[], memberId: string) =>
    summarizeMyWeek({
      rows: weekRows.filter((row) => row.memberId === memberId),
      weekStart,
      minWeeklyHours,
    }).registeredMinutes;

  return {
    before: rows
      .filter((row) => isShown(row) && isVisible(row))
      .sort(byStart)
      .map((row) => toItem(row, false, memberNameById)),
    after: [...rows.filter(isShown).map(applyPatch), ...createdRows]
      .filter(isVisible)
      .sort(byStart)
      .map((row) =>
        toItem(
          row,
          patchById.has(row.id) || row.id.startsWith('planned-'),
          memberNameById,
        ),
      ),
    hours: memberIds
      .map((memberId) => ({
        memberId,
        memberName: memberNameById.get(memberId) ?? null,
        beforeMinutes: readWeekMinutes(rows, memberId),
        afterMinutes: readWeekMinutes(afterRows, memberId),
      }))
      .filter((entry) => entry.beforeMinutes !== entry.afterMinutes),
    minWeeklyMinutes,
    error: null,
  };
};
