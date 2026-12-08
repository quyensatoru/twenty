import { describe, expect, it } from 'vitest';

import {
  type TimesheetDetailShift,
  type TimesheetRowEntry,
} from '../../../../../types/timesheet-overview';
import { type TimesheetValues } from '../../../../../types/timesheet-values';
import {
  groupTimesheetDetail,
  listUnconfirmedRows,
  readConfirmationState,
  readTimesheetFigures,
  readTimesheetSteps,
} from '../timesheet-view.util';

const ZERO: TimesheetValues = {
  shiftCount: 0,
  regularMinutes: 0,
  holiday15Minutes: 0,
  holiday2Minutes: 0,
  convertedMinutes: 0,
  lateCount: 0,
  lateMinutes: 0,
  missedPunchCount: 0,
  lateCancelCount: 0,
  lateCancelMinutes: 0,
  slowReplyCount: 0,
  verySlowReplyCount: 0,
};

const row = (overrides: Partial<TimesheetRowEntry>): TimesheetRowEntry => ({
  ...ZERO,
  id: 'row',
  month: '2026-11',
  memberId: 'member',
  memberName: 'Linh LT1',
  confirmation: 'PENDING',
  disputeNote: null,
  resolutionNote: null,
  lockedAt: null,
  computedAt: '2026-11-30T18:00:00.000Z',
  reopenedAt: null,
  isOwnRow: false,
  isConfirmationOpen: true,
  isReopened: false,
  isBeforeConfirmation: false,
  ...overrides,
});

// 00:00 ICT 04/12: the first instant after the day-3 deadline.
const CLOSES_AT = '2026-12-03T17:00:00.000Z';

const steps = (overrides: Partial<Parameters<typeof readTimesheetSteps>[0]>) =>
  readTimesheetSteps({
    computedAt: '2026-11-30T18:00:00.000Z',
    isLocked: false,
    lockedAt: null,
    memberCount: 6,
    confirmationCounts: { pending: 6, confirmed: 0, disputed: 0 },
    confirmClosesAt: CLOSES_AT,
    isConfirmationOpen: true,
    ...overrides,
  });

describe('readTimesheetSteps', () => {
  it('waits for the manager once the month is computed', () => {
    const result = steps({});

    expect(
      [result.compute, result.lock, result.confirm, result.send].map(
        (step) => step.state,
      ),
    ).toEqual(['DONE', 'CURRENT', 'TODO', 'TODO']);
  });

  it('counts confirmations with the day-3 deadline after the lock', () => {
    const result = steps({
      isLocked: true,
      lockedAt: '2026-12-01T03:00:00.000Z',
      confirmationCounts: { pending: 1, confirmed: 4, disputed: 1 },
    });

    expect(result.confirm).toEqual({
      state: 'CURRENT',
      confirmedCount: 4,
      memberCount: 6,
      deadlineDate: '2026-12-03',
      isClosed: false,
      isReopenedPastDeadline: false,
    });
    expect(result.send.state).toBe('TODO');
  });

  it('moves to sending once everyone confirmed or the deadline passed', () => {
    expect(
      steps({
        isLocked: true,
        confirmationCounts: { pending: 0, confirmed: 6, disputed: 0 },
      }).send.state,
    ).toBe('CURRENT');
    expect(
      steps({
        isLocked: true,
        isConfirmationOpen: false,
        confirmationCounts: { pending: 2, confirmed: 4, disputed: 0 },
      }).confirm,
    ).toMatchObject({ state: 'DONE', isClosed: true });
  });

  it('keeps a confirmation done before the lock and starts at compute without rows', () => {
    const early = steps({
      confirmationCounts: { pending: 0, confirmed: 6, disputed: 0 },
    });

    expect([early.lock.state, early.confirm.state]).toEqual([
      'CURRENT',
      'DONE',
    ]);
    expect(steps({ memberCount: 0, computedAt: null }).compute.state).toBe(
      'CURRENT',
    );
  });

  it("follows a CS's own reopened row past the month deadline", () => {
    const ownSteps = readTimesheetSteps(
      {
        computedAt: '2026-11-30T18:00:00.000Z',
        isLocked: true,
        lockedAt: '2026-12-01T03:00:00.000Z',
        memberCount: 1,
        confirmationCounts: { pending: 1, confirmed: 0, disputed: 0 },
        confirmClosesAt: CLOSES_AT,
        isConfirmationOpen: false,
      },
      { isConfirmationOpen: true },
    );

    expect(ownSteps.confirm).toMatchObject({
      state: 'CURRENT',
      isClosed: false,
      isReopenedPastDeadline: true,
    });
  });

  it('closes a CS row the month deadline closed and keeps an open month open', () => {
    expect(
      readTimesheetSteps(
        {
          computedAt: '2026-11-30T18:00:00.000Z',
          isLocked: true,
          lockedAt: '2026-12-01T03:00:00.000Z',
          memberCount: 1,
          confirmationCounts: { pending: 1, confirmed: 0, disputed: 0 },
          confirmClosesAt: CLOSES_AT,
          isConfirmationOpen: false,
        },
        { isConfirmationOpen: false },
      ).confirm,
    ).toMatchObject({
      state: 'DONE',
      isClosed: true,
      isReopenedPastDeadline: false,
    });
    expect(steps({ isLocked: true }).confirm.isReopenedPastDeadline).toBe(
      false,
    );
  });
});

describe('readTimesheetFigures', () => {
  it('shows AC-25 holiday hours: 126 regular, 5 at x2, 136 converted', () => {
    expect(
      readTimesheetFigures({
        ...ZERO,
        shiftCount: 26,
        regularMinutes: 126 * 60,
        holiday2Minutes: 5 * 60,
        convertedMinutes: 136 * 60,
      }),
    ).toMatchObject({
      shiftCount: 26,
      regularHours: '126',
      holiday15Hours: '0',
      holiday2Hours: '5',
      convertedHours: '136',
    });
  });

  it('shows AC-26 late cancel as 1 time, 4h, other figures untouched', () => {
    expect(
      readTimesheetFigures({
        ...ZERO,
        regularMinutes: 120 * 60,
        convertedMinutes: 120 * 60,
        lateCancelCount: 1,
        lateCancelMinutes: 240,
      }),
    ).toMatchObject({
      regularHours: '120',
      convertedHours: '120',
      lateCancelCount: 1,
      lateCancelHours: '4',
    });
  });

  it('keeps partial hours to two decimals', () => {
    expect(
      readTimesheetFigures({ ...ZERO, regularMinutes: 125 }).regularHours,
    ).toBe('2.08');
  });
});

describe('readConfirmationState', () => {
  it('reads each row state from its own deadline flag', () => {
    expect(readConfirmationState(row({ confirmation: 'CONFIRMED' }))).toBe(
      'CONFIRMED',
    );
    expect(readConfirmationState(row({ confirmation: 'DISPUTED' }))).toBe(
      'DISPUTED',
    );
    expect(
      readConfirmationState(
        row({ isReopened: true, isConfirmationOpen: true }),
      ),
    ).toBe('REOPENED');
    expect(readConfirmationState(row({}))).toBe('PENDING');
    expect(readConfirmationState(row({ isConfirmationOpen: false }))).toBe(
      'EXPIRED',
    );
  });

  it('reads a row of a month still running as not open yet, not expired', () => {
    expect(
      readConfirmationState(
        row({ isConfirmationOpen: false, isBeforeConfirmation: true }),
      ),
    ).toBe('NOT_OPEN');
  });

  it('lists every row not confirmed yet', () => {
    expect(
      listUnconfirmedRows([
        row({ id: 'a', confirmation: 'CONFIRMED' }),
        row({ id: 'b', confirmation: 'DISPUTED' }),
        row({ id: 'c' }),
      ]).map((entry) => entry.id),
    ).toEqual(['b', 'c']);
  });
});

const detailShift = (
  overrides: Partial<TimesheetDetailShift>,
): TimesheetDetailShift => ({
  id: 'shift',
  date: '2026-11-24',
  memberId: 'member',
  status: 'COMPLETED',
  templateCode: 'TC-TT-C',
  templateName: 'Chiều',
  startTime: '14:00',
  endTime: '19:00',
  startsAt: '2026-11-24T07:00:00.000Z',
  endsAt: '2026-11-24T12:00:00.000Z',
  checkInAt: '2026-11-24T07:00:00.000Z',
  checkOutAt: '2026-11-24T12:00:00.000Z',
  checkInLateMinutes: null,
  workingMinutes: 300,
  rateMultiplier: 2,
  source: 'FIXED',
  isLateCancel: false,
  previousStartTime: null,
  previousEndTime: null,
  cancelledViaRequest: false,
  lostMinutes: 0,
  ...overrides,
});

describe('groupTimesheetDetail', () => {
  it('groups by Monday week in time order and sums completed hours only', () => {
    const weeks = groupTimesheetDetail([
      detailShift({
        id: 'tue',
        date: '2026-11-25',
        startsAt: '2026-11-25T07:00:00.000Z',
      }),
      detailShift({ id: 'mon' }),
      detailShift({
        id: 'cancelled',
        date: '2026-11-28',
        startsAt: '2026-11-28T13:00:00.000Z',
        status: 'CANCELLED',
        isLateCancel: true,
        workingMinutes: 0,
        lostMinutes: 240,
      }),
      detailShift({
        id: 'next-week',
        date: '2026-11-30',
        startsAt: '2026-11-29T17:00:00.000Z',
        workingMinutes: 240,
      }),
    ]);

    expect(
      weeks.map((week) => ({
        weekStart: week.weekStart,
        weekEnd: week.weekEnd,
        ids: week.shifts.map((shift) => shift.id),
        workedShiftCount: week.workedShiftCount,
        workedMinutes: week.workedMinutes,
      })),
    ).toEqual([
      {
        weekStart: '2026-11-23',
        weekEnd: '2026-11-29',
        ids: ['mon', 'tue', 'cancelled'],
        workedShiftCount: 2,
        workedMinutes: 600,
      },
      {
        weekStart: '2026-11-30',
        weekEnd: '2026-12-06',
        ids: ['next-week'],
        workedShiftCount: 1,
        workedMinutes: 240,
      },
    ]);
  });
});
