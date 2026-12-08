import { type ApiClient } from '../../types/api-client';
import { type MonthlyTimesheetRow } from '../../types/monthly-timesheet-row';
import { type TimesheetValues } from '../../types/timesheet-values';
import { buildMonthlyTimesheetName } from '../../utils/build-record-names.util';
import { computeMonthlyTimesheet } from '../../utils/compute-monthly-timesheet.util';
import { readWaitLevelByNow } from '../../utils/compute-response-waits.util';
import {
  areTimesheetValuesEqual,
  hasTimesheetActivity,
  pickRowPerMember,
  readTimesheetValues,
} from '../../utils/timesheet-rows.util';
import { fetchMemberNames } from './fetch-member-names.util';
import { listActiveSpecialDays } from './list-active-special-days.util';
import { listMonthShifts } from './list-month-shifts.util';
import { listMonthTimesheets } from './list-month-timesheets.util';
import { listMonthWaits } from './list-month-waits.util';
import { listShiftMembers } from './list-shift-members.util';
import { readShiftSettings } from './read-shift-settings.util';
import {
  createTimesheetRow,
  updateTimesheetRow,
} from './write-timesheet-row.util';

export type MonthlyComputeResult = {
  created: number;
  updated: number;
  skippedLocked: number;
};

// A figure that moved under a member who already confirmed reopens the row for
// them, whatever the day. A dispute stays open: the manager answers it.
const buildRecomputePatch = ({
  row,
  name,
  values,
  now,
}: {
  row: MonthlyTimesheetRow;
  name: string;
  values: TimesheetValues;
  now: Date;
}): Record<string, unknown> => ({
  ...values,
  name,
  computedAt: now.toISOString(),
  ...(row.confirmation === 'CONFIRMED' &&
  !areTimesheetValuesEqual(readTimesheetValues(row), values)
    ? { confirmation: 'PENDING', reopenedAt: now.toISOString() }
    : {}),
});

// The month's waits as the timesheet counts them, and the holidays it pays by.
const loadMonthRates = async (client: ApiClient, month: string, now: Date) => {
  const [waits, holidays, settings] = await Promise.all([
    listMonthWaits({ client, month }),
    listActiveSpecialDays(client),
    readShiftSettings(client),
  ]);

  return {
    waits: waits.map((wait) => readWaitLevelByNow(wait, now, settings)),
    holidays,
  };
};

// Figures of one member's month, read from that member's segments and the
// month's counted Crisp waits.
export const computeMemberTimesheetValues = async ({
  client,
  month,
  memberId,
  now = new Date(),
}: {
  client: ApiClient;
  month: string;
  memberId: string;
  now?: Date;
}): Promise<TimesheetValues> => {
  const [shifts, { waits, holidays }] = await Promise.all([
    listMonthShifts({ client, month, memberId }),
    loadMonthRates(client, month, now),
  ]);

  return computeMonthlyTimesheet({ month, memberId, shifts, waits, holidays });
};

// Creates or refreshes every member's row of `month` (the 1st-of-month tick
// and the manager's recompute). A locked row is never touched, and a locked
// month gets no new row. Confirmation, notes and lock state survive a refresh.
export const runMonthlyCompute = async (
  client: ApiClient,
  month: string,
  now: Date = new Date(),
): Promise<MonthlyComputeResult> => {
  const allRows = await listMonthTimesheets(client, month);
  const isLocked = allRows.some((row) => row.lockedAt !== null);
  const rowByMemberId = new Map(
    pickRowPerMember(allRows).flatMap((row) =>
      row.memberId === null ? [] : [[row.memberId, row] as const],
    ),
  );
  const [shifts, { waits, holidays }, shiftMembers] = await Promise.all([
    listMonthShifts({ client, month }),
    loadMonthRates(client, month, now),
    listShiftMembers(client),
  ]);
  const activeCsMemberIds = new Set(
    shiftMembers.flatMap((member) =>
      member.isActive && member.memberRole === 'CS' && member.memberId !== null
        ? [member.memberId]
        : [],
    ),
  );
  const memberIds = new Set([
    ...activeCsMemberIds,
    ...rowByMemberId.keys(),
    ...shifts.flatMap((shift) =>
      shift.memberId === null ? [] : [shift.memberId],
    ),
  ]);
  const memberNameById = await fetchMemberNames(client, [...memberIds]);
  const result: MonthlyComputeResult = {
    created: 0,
    updated: 0,
    skippedLocked: 0,
  };

  for (const memberId of memberIds) {
    const existingRow = rowByMemberId.get(memberId);

    if (existingRow !== undefined && existingRow.lockedAt !== null) {
      result.skippedLocked += 1;
      continue;
    }

    const values = computeMonthlyTimesheet({
      month,
      memberId,
      shifts,
      waits,
      holidays,
    });
    const name = buildMonthlyTimesheetName({
      memberName: memberNameById.get(memberId) ?? null,
      month,
    });

    if (existingRow !== undefined) {
      await updateTimesheetRow(
        client,
        existingRow.id,
        buildRecomputePatch({ row: existingRow, name, values, now }),
      );
      result.updated += 1;
      continue;
    }

    // A manager or a member who left only gets a row when there is something to show.
    if (!activeCsMemberIds.has(memberId) && !hasTimesheetActivity(values)) {
      continue;
    }

    if (isLocked) {
      result.skippedLocked += 1;
      continue;
    }

    await createTimesheetRow(client, {
      name,
      month,
      memberId,
      ...values,
      computedAt: now.toISOString(),
    });
    result.created += 1;
  }

  return result;
};
