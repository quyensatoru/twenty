import { describe, expect, it } from 'vitest';

import {
  getTimesheetConfirmClosesAt,
  isTimesheetConfirmable,
  isTimesheetConfirmationOpen,
  isTimesheetReopened,
  planTimesheetConfirmation,
  readConfirmationAction,
} from '../timesheet-confirmation.util';
import { buildTimesheetRow } from './timesheet-fixtures';

// 00:00 ICT on the 4th is 17:00Z on the 3rd.
const LAST_OPEN_MINUTE = new Date('2026-12-03T23:59:00+07:00');
const FIRST_CLOSED_INSTANT = new Date('2026-12-04T00:00:00+07:00');
const DURING_WINDOW = new Date('2026-12-02T09:00:00+07:00');
const DAY_FIVE = new Date('2026-12-05T10:00:00+07:00');

// Never answered: the deadline is the only thing that can close it.
const UNANSWERED_ROW = buildTimesheetRow({ confirmation: 'PENDING' });
// A manager's resolve (or a recompute) reopened it.
const REOPENED_ROW = buildTimesheetRow({
  confirmation: 'PENDING',
  disputeNote: 'Missing the 12th',
  resolutionNote: 'Added the 12th',
  reopenedAt: '2026-12-05T03:00:00.000Z',
});

describe('timesheet confirmation window', () => {
  it('closes at 00:00 ICT of day 4 of the next month', () => {
    expect(getTimesheetConfirmClosesAt('2026-11').toISOString()).toBe(
      '2026-12-03T17:00:00.000Z',
    );
  });

  it('rolls into the next year for December', () => {
    expect(getTimesheetConfirmClosesAt('2026-12').toISOString()).toBe(
      '2027-01-03T17:00:00.000Z',
    );
  });

  it('keeps the whole of day 3 open and shuts at the next midnight', () => {
    expect(isTimesheetConfirmationOpen('2026-11', LAST_OPEN_MINUTE)).toBe(true);
    expect(isTimesheetConfirmationOpen('2026-11', FIRST_CLOSED_INSTANT)).toBe(
      false,
    );
  });

  it('is open before the month is even over', () => {
    expect(
      isTimesheetConfirmationOpen('2026-11', new Date('2026-11-20T09:00:00Z')),
    ).toBe(true);
  });
});

describe('planTimesheetConfirmation', () => {
  it('refuses an answer while the month is still running', () => {
    const midMonth = new Date('2026-11-20T09:00:00+07:00');

    expect(
      planTimesheetConfirmation({
        month: '2026-11',
        row: UNANSWERED_ROW,
        action: 'CONFIRM',
        note: null,
        now: midMonth,
      }),
    ).toEqual({ ok: false, error: 'This month has not ended yet.' });
    expect(
      isTimesheetConfirmable({
        month: '2026-11',
        row: REOPENED_ROW,
        now: midMonth,
      }),
    ).toBe(false);
  });

  it('confirms inside the window and drops an earlier dispute note', () => {
    expect(
      planTimesheetConfirmation({
        month: '2026-11',
        row: UNANSWERED_ROW,
        action: 'CONFIRM',
        note: 'ignored',
        now: DURING_WINDOW,
      }),
    ).toEqual({
      ok: true,
      patch: {
        confirmation: 'CONFIRMED',
        disputeNote: null,
        reopenedAt: null,
      },
    });
  });

  it('disputes with a trimmed note and clears the reply to an older dispute', () => {
    expect(
      planTimesheetConfirmation({
        month: '2026-11',
        row: UNANSWERED_ROW,
        action: 'DISPUTE',
        note: '  Missing the 12th  ',
        now: DURING_WINDOW,
      }),
    ).toEqual({
      ok: true,
      patch: {
        confirmation: 'DISPUTED',
        disputeNote: 'Missing the 12th',
        resolutionNote: null,
        reopenedAt: null,
      },
    });
  });

  it.each([null, '', '   '])(
    'refuses a dispute without a note (%s)',
    (note) => {
      expect(
        planTimesheetConfirmation({
          month: '2026-11',
          row: UNANSWERED_ROW,
          action: 'DISPUTE',
          note,
          now: DURING_WINDOW,
        }),
      ).toEqual({
        ok: false,
        error: 'Explain what is wrong when you dispute the month.',
      });
    },
  );

  it.each(['CONFIRM', 'DISPUTE'] as const)(
    'refuses %s after the deadline (edge 22: the row stays as it is)',
    (action) => {
      expect(
        planTimesheetConfirmation({
          month: '2026-11',
          row: UNANSWERED_ROW,
          action,
          note: 'Missing the 12th',
          now: FIRST_CLOSED_INSTANT,
        }),
      ).toEqual({
        ok: false,
        error: 'The confirmation period for this month has ended.',
      });
    },
  );

  it('lets a reopened row be answered after the deadline', () => {
    expect(
      planTimesheetConfirmation({
        month: '2026-11',
        row: REOPENED_ROW,
        action: 'CONFIRM',
        note: null,
        now: DAY_FIVE,
      }),
    ).toEqual({
      ok: true,
      patch: {
        confirmation: 'CONFIRMED',
        disputeNote: null,
        reopenedAt: null,
      },
    });
    expect(
      planTimesheetConfirmation({
        month: '2026-11',
        row: REOPENED_ROW,
        action: 'DISPUTE',
        note: 'Still missing the 14th',
        now: DAY_FIVE,
      }),
    ).toMatchObject({ ok: true, patch: { confirmation: 'DISPUTED' } });
  });

  it('still refuses an unanswered row on day 5', () => {
    expect(
      planTimesheetConfirmation({
        month: '2026-11',
        row: UNANSWERED_ROW,
        action: 'CONFIRM',
        note: null,
        now: DAY_FIVE,
      }),
    ).toEqual({
      ok: false,
      error: 'The confirmation period for this month has ended.',
    });
  });

  it('reads only the two actions', () => {
    expect(readConfirmationAction('CONFIRM')).toBe('CONFIRM');
    expect(readConfirmationAction('DISPUTE')).toBe('DISPUTE');
    expect(readConfirmationAction('confirm')).toBeNull();
    expect(readConfirmationAction(undefined)).toBeNull();
  });
});

describe('reopened rows', () => {
  it('is reopened exactly when reopenedAt is set', () => {
    expect(isTimesheetReopened(REOPENED_ROW)).toBe(true);
    expect(isTimesheetReopened(UNANSWERED_ROW)).toBe(false);
  });

  it('does not read a manager reply as a reopen', () => {
    expect(
      isTimesheetReopened(
        buildTimesheetRow({
          confirmation: 'PENDING',
          resolutionNote: 'Checked',
        }),
      ),
    ).toBe(false);
    expect(
      isTimesheetReopened(
        buildTimesheetRow({
          confirmation: 'DISPUTED',
          resolutionNote: 'Checked',
        }),
      ),
    ).toBe(false);
  });

  it('is confirmable inside the window, or after it only when reopened', () => {
    expect(
      isTimesheetConfirmable({
        month: '2026-11',
        row: UNANSWERED_ROW,
        now: DURING_WINDOW,
      }),
    ).toBe(true);
    expect(
      isTimesheetConfirmable({
        month: '2026-11',
        row: UNANSWERED_ROW,
        now: DAY_FIVE,
      }),
    ).toBe(false);
    expect(
      isTimesheetConfirmable({
        month: '2026-11',
        row: REOPENED_ROW,
        now: DAY_FIVE,
      }),
    ).toBe(true);
  });

  it('refuses a past-deadline answer on a row with only a manager reply', () => {
    expect(
      planTimesheetConfirmation({
        month: '2026-11',
        row: buildTimesheetRow({
          confirmation: 'PENDING',
          resolutionNote: 'Checked',
        }),
        action: 'CONFIRM',
        note: null,
        now: DAY_FIVE,
      }),
    ).toEqual({
      ok: false,
      error: 'The confirmation period for this month has ended.',
    });
  });
});
