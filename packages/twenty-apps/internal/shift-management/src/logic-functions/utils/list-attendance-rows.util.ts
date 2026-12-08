import { SHIFT_ATTENDANCE_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type AttendanceShiftRow } from '../../types/attendance-shift-row';
import { NON_ATTENDANCE_STATUSES } from '../../utils/derive-attendance.util';
import { type AttendanceQuery } from '../../utils/read-attendance-query.util';
import { listAllPages } from './list-all-pages.util';

// A cancelled or open segment carries no attendance, so it never shows. `date`
// is an ICT calendar day in a TEXT column: one operator per clause, hence the
// `and` of two. A legacy row (no instants) is listed by its date.
export const listAttendanceRows = async ({
  client,
  query,
}: {
  client: ApiClient;
  query: Pick<
    AttendanceQuery,
    'fromDate' | 'toDate' | 'memberId' | 'shiftTemplateId'
  >;
}): Promise<AttendanceShiftRow[]> => {
  const rows = await listAllPages<AttendanceShiftRow>({
    client,
    queryName: 'shifts',
    filter: {
      and: [
        { date: { gte: query.fromDate } },
        { date: { lte: query.toDate } },
        ...(query.memberId === null
          ? []
          : [{ memberId: { eq: query.memberId } }]),
        ...(query.shiftTemplateId === null
          ? []
          : [{ shiftTemplateId: { eq: query.shiftTemplateId } }]),
      ],
    },
    orderBy: [
      { date: 'AscNullsLast' },
      { startTime: 'AscNullsLast' },
      { id: 'AscNullsLast' },
    ],
    selection: SHIFT_ATTENDANCE_SELECTION,
  });

  return rows.filter(
    (row) =>
      row.memberId !== null && !NON_ATTENDANCE_STATUSES.includes(row.status),
  );
};
