import {
  type ScheduleEmptySlot,
  type ScheduleLateCancel,
} from '../types/schedule-overview';
import { type ScheduleShiftRow } from '../types/schedule-shift-row';
import { type OpenSegment } from './build-open-segments.util';
import { type ScheduleTemplate } from './build-schedule-grid.util';
import { type CoverageCell } from './compute-week-coverage.util';
import { countSlotSeats } from './slot-seats.util';

type MemberNames = ReadonlyMap<string, string | null>;

// A later shrink re-stamps cancelledAt, so a banner already seen comes back.
export const isUnseenLateCancel = (
  row: Pick<
    ScheduleShiftRow,
    'isLateCancel' | 'cancelledAt' | 'cancelledViaRequest' | 'cancelSeenAt'
  >,
): boolean =>
  row.isLateCancel &&
  row.cancelledAt !== null &&
  !row.cancelledViaRequest &&
  (row.cancelSeenAt === null ||
    Date.parse(row.cancelSeenAt) < Date.parse(row.cancelledAt));

// The red "Huỷ sát giờ" banners, newest first.
export const selectLateCancelBanners = (
  rows: ScheduleShiftRow[],
  memberNameById: MemberNames,
): ScheduleLateCancel[] =>
  rows
    .filter(isUnseenLateCancel)
    .sort((left, right) =>
      (right.cancelledAt ?? '').localeCompare(left.cancelledAt ?? ''),
    )
    .map((row) => ({
      shiftId: row.id,
      memberId: row.memberId,
      memberName:
        row.memberId === null
          ? null
          : (memberNameById.get(row.memberId) ?? null),
      date: row.date,
      templateName: row.templateName ?? row.templateCode,
      savedStartTime: row.previousStartTime ?? row.startTime,
      savedEndTime: row.previousEndTime ?? row.endTime,
      keptEndTime: row.status === 'CANCELLED' ? null : row.endTime,
      startsAt: row.startsAt,
      savedAt: row.savedAt,
      cancelledAt: row.cancelledAt ?? '',
    }));

// The orange banner: required hours that can still be staffed. Open and freed
// pieces come from the open segments and are assigned through a manager claim;
// only seats no row accounts for are offered whole (schedule-assign).
export const listScheduleEmptySlots = ({
  cells,
  templates,
  rows,
  segments,
}: {
  cells: CoverageCell[];
  templates: ScheduleTemplate[];
  rows: ScheduleShiftRow[];
  segments: OpenSegment[];
}): ScheduleEmptySlot[] => {
  const templateById = new Map(
    templates.map((template) => [template.id, template]),
  );
  const requiredSlotKeys = new Set(
    cells
      .filter((cell) => cell.isRequired)
      .map((cell) => `${cell.shiftTemplateId}|${cell.date}`),
  );

  const pieces = segments.flatMap((segment) => {
    const template =
      segment.shiftTemplateId === null
        ? undefined
        : templateById.get(segment.shiftTemplateId);

    if (
      template === undefined ||
      segment.kind === 'LEAVE' ||
      !requiredSlotKeys.has(`${template.id}|${segment.date}`)
    ) {
      return [];
    }

    return segment.freePieces.map((piece) => ({
      key: `${segment.shiftId}|${piece.startTime}`,
      shiftTemplateId: template.id,
      date: segment.date,
      templateName: template.name,
      templateCode: template.code,
      startTime: piece.startTime,
      endTime: piece.endTime,
      missingCount: 1,
      openShiftId: segment.shiftId,
      isCancelled: segment.kind === 'FREED',
    }));
  });

  const wholeSeats = cells.flatMap((cell) => {
    const template = templateById.get(cell.shiftTemplateId);

    if (template === undefined || !cell.isRequired || !cell.isUpcoming) {
      return [];
    }

    const missingCount =
      cell.headcount -
      countSlotSeats(
        rows.filter(
          (row) =>
            row.shiftTemplateId === cell.shiftTemplateId &&
            row.date === cell.date,
        ),
      );

    return missingCount > 0
      ? [
          {
            key: `${cell.shiftTemplateId}|${cell.date}|slot`,
            shiftTemplateId: cell.shiftTemplateId,
            date: cell.date,
            templateName: template.name,
            templateCode: template.code,
            startTime: template.startTime,
            endTime: template.endTime,
            missingCount,
            openShiftId: null,
            isCancelled: false,
          },
        ]
      : [];
  });

  return [...pieces, ...wholeSeats].sort(
    (left, right) =>
      left.date.localeCompare(right.date) ||
      left.startTime.localeCompare(right.startTime) ||
      left.key.localeCompare(right.key),
  );
};
