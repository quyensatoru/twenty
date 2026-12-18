import { describe, expect, it } from 'vitest';

import {
  validateCheckIn,
  validateCheckOut,
} from '../validate-attendance-action.util';
import {
  buildNightShift,
  buildShift,
  ictInstant,
  NIGHT_SHIFT_DATE,
  SETTINGS,
} from './attendance-fixtures';

const checkedInShift = (checkInTime = '14:00') =>
  buildShift({
    status: 'IN_PROGRESS',
    checkInAt: ictInstant(checkInTime).toISOString(),
  });

describe('validateCheckIn', () => {
  it.each(['CANCELLED', 'OPEN', 'UNFILLED', 'ABSENT', 'AUTO_CLOSED'])(
    'rejects a %s shift',
    (status) => {
      expect(
        validateCheckIn({
          shift: buildShift({ status }),
          settings: SETTINGS,
          now: ictInstant('14:00'),
        }),
      ).toEqual({ ok: false, error: 'Shift is not open for check-in.' });
    },
  );

  it('keeps the first check-in and reports a second one (edge 10)', () => {
    const outcome = validateCheckIn({
      shift: checkedInShift('14:00'),
      settings: SETTINGS,
      now: ictInstant('14:05'),
    });

    expect(outcome).toEqual({ ok: false, error: 'Already checked in.' });
  });

  it('reports a check-in on a completed shift as already checked in', () => {
    const outcome = validateCheckIn({
      shift: buildShift({
        status: 'COMPLETED',
        checkInAt: ictInstant('14:00').toISOString(),
        checkOutAt: ictInstant('19:00').toISOString(),
      }),
      settings: SETTINGS,
      now: ictInstant('19:05'),
    });

    expect(outcome).toEqual({ ok: false, error: 'Already checked in.' });
  });

  it('refuses a legacy row that has no scheduled instants', () => {
    const outcome = validateCheckIn({
      shift: buildShift({ startsAt: null, endsAt: null }),
      settings: SETTINGS,
      now: ictInstant('14:00'),
    });

    expect(outcome).toEqual({
      ok: false,
      error:
        'This shift has no scheduled start and end time, so attendance cannot be recorded.',
    });
  });

  it('rejects before the window opens and says when it opens', () => {
    const outcome = validateCheckIn({
      shift: buildShift(),
      settings: SETTINGS,
      now: ictInstant('13:30'),
    });

    expect(outcome).toEqual({
      ok: false,
      error: 'Too early to check in — opens {opensAt} ICT.',
      values: { opensAt: '13:45' },
    });
  });

  it('opens exactly checkInOpensBeforeMinutes before the start', () => {
    const outcome = validateCheckIn({
      shift: buildShift(),
      settings: SETTINGS,
      now: ictInstant('13:45'),
    });

    expect(outcome.ok).toBe(true);
  });

  it('reads the opening time from the settings', () => {
    const shift = buildShift();

    expect(
      validateCheckIn({
        shift,
        settings: { ...SETTINGS, checkInOpensBeforeMinutes: 30 },
        now: ictInstant('13:30'),
      }).ok,
    ).toBe(true);
    expect(
      validateCheckIn({
        shift,
        settings: { ...SETTINGS, checkInOpensBeforeMinutes: 5 },
        now: ictInstant('13:30'),
      }),
    ).toMatchObject({ ok: false, values: { opensAt: '13:55' } });
  });

  it('rejects once the scheduled window has ended', () => {
    const outcome = validateCheckIn({
      shift: buildShift(),
      settings: SETTINGS,
      now: ictInstant('19:01'),
    });

    expect(outcome).toEqual({
      ok: false,
      error: 'Too late to check in — the shift window has ended.',
    });
  });

  it('records the check-in on time with no late minutes', () => {
    const now = ictInstant('14:00');

    expect(
      validateCheckIn({ shift: buildShift(), settings: SETTINGS, now }),
    ).toEqual({
      ok: true,
      patch: {
        checkInAt: now.toISOString(),
        status: 'IN_PROGRESS',
        checkInLateMinutes: null,
      },
    });
  });

  it('records the minutes after the start when later than lateAfterMinutes (AC-12)', () => {
    const outcome = validateCheckIn({
      shift: buildShift(),
      settings: SETTINGS,
      now: ictInstant('14:11'),
    });

    expect(outcome.ok && outcome.patch.checkInLateMinutes).toBe(11);
  });

  it('does not count a check-in within lateAfterMinutes as late', () => {
    const shift = buildShift();
    const atGraceLimit = validateCheckIn({
      shift,
      settings: SETTINGS,
      now: ictInstant('14:05'),
    });
    const pastGraceLimit = validateCheckIn({
      shift,
      settings: SETTINGS,
      now: ictInstant('14:06'),
    });

    expect(atGraceLimit.ok && atGraceLimit.patch.checkInLateMinutes).toBeNull();
    expect(pastGraceLimit.ok && pastGraceLimit.patch.checkInLateMinutes).toBe(
      6,
    );
  });

  it('reads the late threshold from the settings', () => {
    const outcome = validateCheckIn({
      shift: buildShift(),
      settings: { ...SETTINGS, lateAfterMinutes: 0 },
      now: ictInstant('14:01'),
    });

    expect(outcome.ok && outcome.patch.checkInLateMinutes).toBe(1);
  });

  it('allows a check-in at 23:45 for the 00:00 shift of the next day (edge 11)', () => {
    const now = ictInstant('23:45', '2026-12-08');
    const outcome = validateCheckIn({
      shift: buildNightShift(),
      settings: SETTINGS,
      now,
    });

    expect(outcome).toEqual({
      ok: true,
      patch: {
        checkInAt: now.toISOString(),
        status: 'IN_PROGRESS',
        checkInLateMinutes: null,
      },
    });
  });

  it('refuses a check-in before 23:45 for the 00:00 shift', () => {
    const outcome = validateCheckIn({
      shift: buildNightShift(),
      settings: SETTINGS,
      now: ictInstant('23:30', '2026-12-08'),
    });

    expect(outcome).toMatchObject({
      ok: false,
      values: { opensAt: '23:45' },
    });
  });

  it('counts late minutes of the night shift from its own start', () => {
    const outcome = validateCheckIn({
      shift: buildNightShift(),
      settings: SETTINGS,
      now: ictInstant('00:12', NIGHT_SHIFT_DATE),
    });

    expect(outcome.ok && outcome.patch.checkInLateMinutes).toBe(12);
  });
});

describe('validateCheckOut', () => {
  const checkOut = (
    overrides: Partial<Parameters<typeof validateCheckOut>[0]> = {},
  ) =>
    validateCheckOut({
      shift: checkedInShift(),
      settings: SETTINGS,
      now: ictInstant('19:00'),
      crispNotesConfirmed: true,
      handoverNote: null,
      ...overrides,
    });

  it('pays the whole scheduled window after a late check-in and an on-time check-out (AC-12)', () => {
    const checkIn = validateCheckIn({
      shift: buildShift(),
      settings: SETTINGS,
      now: ictInstant('14:11'),
    });

    expect(checkIn.ok && checkIn.patch.checkInLateMinutes).toBe(11);

    const outcome = checkOut({
      shift: buildShift({
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('14:11').toISOString(),
        checkInLateMinutes: 11,
      }),
    });

    expect(outcome).toEqual({
      ok: true,
      patch: {
        checkOutAt: ictInstant('19:00').toISOString(),
        status: 'COMPLETED',
        workingMinutes: 300,
        crispNotesConfirmed: true,
      },
    });
  });

  it('pays up to the check-out when it is more than the tolerance early (edge 12)', () => {
    const outcome = checkOut({ now: ictInstant('18:40') });

    expect(outcome.ok && outcome.patch.workingMinutes).toBe(280);
  });

  it('pays the whole window when the check-out is within the tolerance', () => {
    const atToleranceLimit = checkOut({ now: ictInstant('18:50') });
    const pastToleranceLimit = checkOut({ now: ictInstant('18:49') });

    expect(atToleranceLimit.ok && atToleranceLimit.patch.workingMinutes).toBe(
      300,
    );
    expect(
      pastToleranceLimit.ok && pastToleranceLimit.patch.workingMinutes,
    ).toBe(289);
  });

  it('reads the tolerance from the settings', () => {
    const outcome = checkOut({
      now: ictInstant('18:40'),
      settings: { ...SETTINGS, earlyCheckOutToleranceMinutes: 30 },
    });

    expect(outcome.ok && outcome.patch.workingMinutes).toBe(300);
  });

  it('never pays more than the scheduled window after a late check-out', () => {
    const outcome = checkOut({ now: ictInstant('20:30') });

    expect(outcome.ok && outcome.patch.workingMinutes).toBe(300);
  });

  it('pays the 5h of the night shift checked out on time', () => {
    const outcome = checkOut({
      shift: buildNightShift({
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('23:45', '2026-12-08').toISOString(),
      }),
      now: ictInstant('05:00', NIGHT_SHIFT_DATE),
    });

    expect(outcome.ok && outcome.patch.workingMinutes).toBe(300);
  });

  it('refuses a check-out without the Crisp confirmation when it is required (AC-13)', () => {
    expect(checkOut({ crispNotesConfirmed: false })).toEqual({
      ok: false,
      error:
        'Confirm that you have noted your open Chatwoot conversations before checking out.',
    });
  });

  it('skips the confirmation gate on request without recording a confirmation', () => {
    const outcome = checkOut({
      crispNotesConfirmed: false,
      skipCrispNoteGate: true,
    });

    expect(outcome).toMatchObject({
      ok: true,
      patch: { status: 'COMPLETED', crispNotesConfirmed: false },
    });
  });

  it('still applies every other check-out rule when the gate is skipped', () => {
    expect(
      checkOut({
        shift: buildShift(),
        crispNotesConfirmed: false,
        skipCrispNoteGate: true,
      }),
    ).toEqual({ ok: false, error: 'Not checked in yet.' });
  });

  it('accepts a check-out without the confirmation when the setting is off', () => {
    const outcome = checkOut({
      crispNotesConfirmed: false,
      settings: { ...SETTINGS, requireCrispNoteOnCheckOut: false },
    });

    expect(outcome).toMatchObject({
      ok: true,
      patch: { crispNotesConfirmed: false },
    });
  });

  it('keeps a trimmed handover note and omits an empty one', () => {
    const withNote = checkOut({ handoverNote: '  Hand over inventory  ' });
    const emptyNote = checkOut({ handoverNote: '   ' });

    expect(withNote.ok && withNote.patch.handoverNote).toBe(
      'Hand over inventory',
    );
    expect(emptyNote.ok && 'handoverNote' in emptyNote.patch).toBe(false);
  });

  it('rejects when not checked in yet', () => {
    expect(checkOut({ shift: buildShift() })).toEqual({
      ok: false,
      error: 'Not checked in yet.',
    });
  });

  it('rejects when already checked out', () => {
    const outcome = checkOut({
      shift: buildShift({
        status: 'COMPLETED',
        checkInAt: ictInstant('14:00').toISOString(),
        checkOutAt: ictInstant('19:00').toISOString(),
      }),
    });

    expect(outcome).toEqual({ ok: false, error: 'Already checked out.' });
  });

  it('sends a shift closed by the tick to an attendance fix', () => {
    const outcome = checkOut({
      shift: buildShift({
        status: 'AUTO_CLOSED',
        checkInAt: ictInstant('14:00').toISOString(),
        workingMinutes: 0,
      }),
      now: ictInstant('20:30'),
    });

    expect(outcome).toEqual({
      ok: false,
      error:
        'This shift was closed automatically. Send an attendance fix request instead.',
    });
  });

  it('refuses a check-out on a cancelled shift', () => {
    const outcome = checkOut({
      shift: buildShift({
        status: 'CANCELLED',
        checkInAt: ictInstant('14:00').toISOString(),
      }),
    });

    expect(outcome).toEqual({
      ok: false,
      error: 'This shift is not in progress.',
    });
  });

  it('refuses a legacy row that has no scheduled instants', () => {
    const outcome = checkOut({
      shift: buildShift({
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('14:00').toISOString(),
        startsAt: null,
        endsAt: null,
      }),
    });

    expect(outcome).toEqual({
      ok: false,
      error:
        'This shift has no scheduled start and end time, so attendance cannot be recorded.',
    });
  });
});
