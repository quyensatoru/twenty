import { describe, expect, it } from 'vitest';

import { SHIFT_SETTING_DEFAULTS } from '../../constants/shift-setting-defaults';
import {
  isShiftTickAction,
  planTickActions,
  type TickAction,
  type TickShift,
} from '../plan-tick-actions.util';

const ict = (dateTime: string): Date => new Date(`${dateTime}:00+07:00`);

const shift = (overrides: Partial<TickShift> = {}): TickShift => ({
  id: 'shift-chieu',
  name: 'TC-TT-C 2026-12-08',
  date: '2026-12-08',
  status: 'UPCOMING',
  memberId: 'cs-an',
  templateCode: 'TC-TT-C',
  templateName: 'Chiều',
  startTime: '14:00',
  endTime: '19:00',
  startsAt: ict('2026-12-08T14:00').toISOString(),
  endsAt: ict('2026-12-08T19:00').toISOString(),
  checkInAt: null,
  checkOutAt: null,
  needsCover: false,
  autoClosedAt: null,
  ...overrides,
});

// Tối 19:00–24:00, checked in and never checked out.
const EVENING_SHIFT = shift({
  id: 'shift-toi',
  templateCode: 'TC-TT-T',
  templateName: 'Tối',
  startTime: '19:00',
  endTime: '24:00',
  startsAt: ict('2026-12-08T19:00').toISOString(),
  endsAt: ict('2026-12-09T00:00').toISOString(),
  status: 'IN_PROGRESS',
  checkInAt: ict('2026-12-08T19:02').toISOString(),
});

const MEMBERS = [
  { memberId: 'cs-an', memberRole: 'CS', isActive: true },
  { memberId: 'cs-binh', memberRole: 'CS', isActive: true },
  { memberId: 'cs-left', memberRole: 'CS', isActive: false },
  { memberId: 'manager-lan', memberRole: 'MANAGER', isActive: true },
];

const plan = ({
  now,
  shifts = [],
  submissions = [],
  members = MEMBERS,
  existingKeys = [],
  markedUnfilledShiftIds = [],
  settings = SHIFT_SETTING_DEFAULTS,
}: {
  now: Date;
  shifts?: TickShift[];
  submissions?: { weekStart: string | null; memberId: string | null }[];
  members?: typeof MEMBERS;
  existingKeys?: string[];
  markedUnfilledShiftIds?: string[];
  settings?: Parameters<typeof planTickActions>[0]['settings'];
}): TickAction[] =>
  planTickActions({
    now,
    settings,
    shifts,
    submissions,
    members,
    existingKeys,
    markedUnfilledShiftIds,
  });

const shiftActions = (actions: TickAction[]) =>
  actions
    .filter(isShiftTickAction)
    .map(({ type, dedupeKey, shift: { id } }) => ({ type, dedupeKey, id }));

const typesOf = (actions: TickAction[]) => actions.map(({ type }) => type);

describe('planTickActions: shift actions', () => {
  it('auto-closes a 24:00 shift left open at 01:00, once (AC-14)', () => {
    expect(
      shiftActions(
        plan({ now: ict('2026-12-09T00:59'), shifts: [EVENING_SHIFT] }),
      ),
    ).toEqual([
      {
        type: 'REMIND_CHECK_OUT_AGAIN',
        dedupeKey: 'check-out-reminder:shift-toi:cs-an',
        id: 'shift-toi',
      },
    ]);

    const atOne = shiftActions(
      plan({ now: ict('2026-12-09T01:00'), shifts: [EVENING_SHIFT] }),
    );

    expect(atOne).toEqual([
      { type: 'AUTO_CLOSE', dedupeKey: 'autoclose:shift-toi', id: 'shift-toi' },
    ]);
    expect(
      shiftActions(
        plan({
          now: ict('2026-12-09T01:01'),
          shifts: [EVENING_SHIFT],
          existingKeys: ['autoclose:shift-toi:cs-an'],
        }),
      ),
    ).toEqual([]);
  });

  it('reads the auto-close delay from the settings', () => {
    const settings = { ...SHIFT_SETTING_DEFAULTS, autoCloseAfterMinutes: 90 };

    expect(
      typesOf(
        plan({
          now: ict('2026-12-09T01:00'),
          shifts: [EVENING_SHIFT],
          settings,
        }),
      ).filter((type) => type === 'AUTO_CLOSE'),
    ).toEqual([]);
    expect(
      typesOf(
        plan({
          now: ict('2026-12-09T01:30'),
          shifts: [EVENING_SHIFT],
          settings,
        }),
      ).filter((type) => type === 'AUTO_CLOSE'),
    ).toEqual(['AUTO_CLOSE']);
  });

  it('alerts the CS and managers at 14:10 on a 14:00 shift with no check-in (AC-27)', () => {
    expect(
      shiftActions(plan({ now: ict('2026-12-08T14:09'), shifts: [shift()] })),
    ).toEqual([]);
    expect(
      shiftActions(plan({ now: ict('2026-12-08T14:10'), shifts: [shift()] })),
    ).toEqual([
      {
        type: 'ALERT_NO_CHECK_IN',
        dedupeKey: 'no-check-in:shift-chieu:cs-an',
        id: 'shift-chieu',
      },
    ]);
    expect(
      shiftActions(
        plan({
          now: ict('2026-12-08T14:11'),
          shifts: [shift()],
          existingKeys: [
            'no-check-in:shift-chieu:cs-an:cs-an',
            'no-check-in:shift-chieu:cs-an:manager-lan',
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('reminds to check in from 15 minutes before the start until the start', () => {
    expect(
      shiftActions(plan({ now: ict('2026-12-08T13:44'), shifts: [shift()] })),
    ).toEqual([]);
    expect(
      shiftActions(plan({ now: ict('2026-12-08T13:45'), shifts: [shift()] })),
    ).toEqual([
      {
        type: 'REMIND_CHECK_IN',
        dedupeKey: 'check-in-reminder:shift-chieu:cs-an',
        id: 'shift-chieu',
      },
    ]);
    expect(
      shiftActions(plan({ now: ict('2026-12-08T14:05'), shifts: [shift()] })),
    ).toEqual([]);
  });

  it('reminds before the end and again 30 minutes after it', () => {
    const inProgress = shift({
      status: 'IN_PROGRESS',
      checkInAt: ict('2026-12-08T13:58').toISOString(),
    });

    expect(
      typesOf(
        plan({ now: ict('2026-12-08T18:54'), shifts: [inProgress] }),
      ).filter((type) => type.startsWith('REMIND')),
    ).toEqual([]);
    expect(
      shiftActions(
        plan({ now: ict('2026-12-08T18:55'), shifts: [inProgress] }),
      ),
    ).toEqual([
      {
        type: 'REMIND_END',
        dedupeKey: 'end-reminder:shift-chieu:cs-an',
        id: 'shift-chieu',
      },
    ]);
    expect(
      shiftActions(
        plan({ now: ict('2026-12-08T19:10'), shifts: [inProgress] }),
      ),
    ).toEqual([]);
    expect(
      shiftActions(
        plan({ now: ict('2026-12-08T19:30'), shifts: [inProgress] }),
      ),
    ).toEqual([
      {
        type: 'REMIND_CHECK_OUT_AGAIN',
        dedupeKey: 'check-out-reminder:shift-chieu:cs-an',
        id: 'shift-chieu',
      },
    ]);
  });

  it('marks an ended shift with no check-in absent, also one a manager reopened', () => {
    expect(
      shiftActions(
        plan({ now: ict('2026-12-08T18:59'), shifts: [shift()] }),
      ).map(({ type }) => type),
    ).toEqual(['ALERT_NO_CHECK_IN']);
    expect(
      shiftActions(plan({ now: ict('2026-12-08T19:00'), shifts: [shift()] })),
    ).toEqual([
      {
        type: 'MARK_ABSENT',
        dedupeKey: 'absent:shift-chieu',
        id: 'shift-chieu',
      },
    ]);
    expect(
      shiftActions(plan({ now: ict('2026-12-12T09:00'), shifts: [shift()] })),
    ).toEqual([
      {
        type: 'MARK_ABSENT',
        dedupeKey: 'absent:shift-chieu',
        id: 'shift-chieu',
      },
    ]);
  });

  it('turns an open piece into UNFILLED at the cover deadline', () => {
    const openPiece = shift({
      id: 'open-piece',
      memberId: null,
      status: 'OPEN',
      needsCover: true,
    });

    expect(
      shiftActions(plan({ now: ict('2026-12-08T11:59'), shifts: [openPiece] })),
    ).toEqual([]);
    expect(
      shiftActions(plan({ now: ict('2026-12-08T12:00'), shifts: [openPiece] })),
    ).toEqual([
      {
        type: 'MARK_UNFILLED',
        dedupeKey: 'unfilled:open-piece',
        id: 'open-piece',
      },
    ]);
  });

  it('leaves a row with an undecided leave to its holder and tells managers at the cover deadline', () => {
    const onLeave = shift({ needsCover: true });

    expect(
      shiftActions(plan({ now: ict('2026-12-08T11:59'), shifts: [onLeave] })),
    ).toEqual([]);
    expect(
      shiftActions(plan({ now: ict('2026-12-08T12:00'), shifts: [onLeave] })),
    ).toEqual([
      {
        type: 'ALERT_PENDING_LEAVE',
        dedupeKey: 'pending-leave:shift-chieu',
        id: 'shift-chieu',
      },
    ]);
    // Still the holder's row: reminded, then marked absent if never punched.
    expect(
      shiftActions(
        plan({
          now: ict('2026-12-08T19:30'),
          shifts: [onLeave],
          existingKeys: ['pending-leave:shift-chieu:manager-lan'],
        }),
      ),
    ).toEqual([
      {
        type: 'MARK_ABSENT',
        dedupeKey: 'absent:shift-chieu',
        id: 'shift-chieu',
      },
    ]);
  });

  it('keeps planning an alert until every recipient group has its row', () => {
    expect(
      shiftActions(
        plan({
          now: ict('2026-12-08T14:11'),
          shifts: [shift()],
          existingKeys: ['no-check-in:shift-chieu:cs-an:cs-an'],
        }),
      ).map(({ type }) => type),
    ).toEqual(['ALERT_NO_CHECK_IN']);
  });

  it('still owes the auto-close notice of a row the tick already closed', () => {
    const closed = {
      ...EVENING_SHIFT,
      status: 'AUTO_CLOSED',
      autoClosedAt: ict('2026-12-09T01:00').toISOString(),
    };
    const planned = plan({ now: ict('2026-12-09T01:01'), shifts: [closed] })
      .filter(isShiftTickAction)
      .map(({ type, needsWrite }) => ({ type, needsWrite }));

    expect(planned).toEqual([{ type: 'AUTO_CLOSE', needsWrite: false }]);
    expect(
      shiftActions(
        plan({
          now: ict('2026-12-09T01:02'),
          shifts: [closed],
          existingKeys: [
            'autoclose:shift-toi:cs-an',
            'autoclose:shift-toi:manager-lan',
          ],
        }),
      ),
    ).toEqual([]);
    expect(
      shiftActions(plan({ now: ict('2026-12-10T01:00'), shifts: [closed] })),
    ).toEqual([]);
  });

  it('still owes the unfilled notice of a row the tick emptied, until it ends', () => {
    const emptied = shift({
      status: 'UNFILLED',
      memberId: null,
      needsCover: true,
    });
    const planOn = (now: Date, markedUnfilledShiftIds: string[]) =>
      plan({ now, shifts: [emptied], markedUnfilledShiftIds })
        .filter(isShiftTickAction)
        .map(({ type, needsWrite }) => ({ type, needsWrite }));

    expect(planOn(ict('2026-12-08T12:05'), ['shift-chieu'])).toEqual([
      { type: 'MARK_UNFILLED', needsWrite: false },
    ]);
    // A member leaving also empties rows; those are not the tick's to report.
    expect(planOn(ict('2026-12-08T12:05'), [])).toEqual([]);
    expect(planOn(ict('2026-12-08T19:00'), ['shift-chieu'])).toEqual([]);
  });

  it('still settles a row nobody can be told about', () => {
    expect(
      shiftActions(
        plan({
          now: ict('2026-12-09T01:00'),
          shifts: [EVENING_SHIFT],
          members: [{ memberId: 'cs-an', memberRole: 'CS', isActive: false }],
        }),
      ).map(({ type }) => type),
    ).toEqual(['AUTO_CLOSE']);
  });

  it('skips legacy rows, finished rows and rows that carry no attendance', () => {
    expect(
      shiftActions(
        plan({
          now: ict('2026-12-08T20:00'),
          shifts: [
            shift({ id: 'legacy', startsAt: null, endsAt: null }),
            shift({
              id: 'done',
              status: 'COMPLETED',
              checkInAt: ict('2026-12-08T14:00').toISOString(),
              checkOutAt: ict('2026-12-08T19:00').toISOString(),
            }),
            shift({ id: 'cancelled', status: 'CANCELLED' }),
            shift({ id: 'unfilled', status: 'UNFILLED', memberId: null }),
            shift({ id: 'absent', status: 'ABSENT' }),
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('orders attendance before notifications before scheduled jobs', () => {
    const actions = plan({
      now: ict('2026-12-09T01:00'),
      shifts: [
        shift({
          id: 'night',
          startTime: '01:10',
          endTime: '05:00',
          date: '2026-12-09',
          startsAt: ict('2026-12-09T01:10').toISOString(),
          endsAt: ict('2026-12-09T05:00').toISOString(),
        }),
        EVENING_SHIFT,
      ],
    });

    expect(typesOf(actions).slice(0, 2)).toEqual([
      'AUTO_CLOSE',
      'REMIND_CHECK_IN',
    ]);
    expect(typesOf(actions).slice(2)).toEqual(['GENERATE_WEEK']);
  });
});

describe('planTickActions: scheduled actions', () => {
  const scheduled = (actions: TickAction[]) =>
    actions.filter((action) => !isShiftTickAction(action));

  it('still reminds members without a submission at 20:03 Sunday after a missed 20:00, once', () => {
    const now = ict('2026-12-13T20:03');
    const submissions = [{ weekStart: '2026-12-14', memberId: 'cs-binh' }];
    const reminders = scheduled(
      plan({ now, members: MEMBERS, submissions }),
    ).filter((action) => action.type === 'REMIND_REGISTRATION');

    expect(reminders).toEqual([
      {
        type: 'REMIND_REGISTRATION',
        dedupeKey: 'registration-reminder:2026-12-14:cs-an',
        weekStart: '2026-12-14',
        memberId: 'cs-an',
        deadline: ict('2026-12-13T23:59').toISOString(),
      },
    ]);
    expect(
      typesOf(
        plan({
          now: ict('2026-12-13T20:04'),
          members: MEMBERS,
          submissions,
          existingKeys: ['registration-reminder:2026-12-14:cs-an:cs-an'],
        }),
      ),
    ).not.toContain('REMIND_REGISTRATION');
  });

  it('does not remind before the reminder time or after the deadline', () => {
    expect(
      typesOf(plan({ now: ict('2026-12-13T19:59'), members: MEMBERS })),
    ).not.toContain('REMIND_REGISTRATION');
    expect(
      typesOf(plan({ now: ict('2026-12-14T00:01'), members: MEMBERS })),
    ).not.toContain('REMIND_REGISTRATION');
  });

  it('sends the deadline digest for the coming week from Sunday 23:59, catching up until noon', () => {
    const digest = {
      type: 'DEADLINE_DIGEST',
      dedupeKey: 'digest:2026-12-14',
      weekStart: '2026-12-14',
    };

    expect(
      scheduled(plan({ now: ict('2026-12-13T23:58') })),
    ).not.toContainEqual(digest);
    expect(scheduled(plan({ now: ict('2026-12-13T23:59') }))).toContainEqual(
      digest,
    );
    expect(scheduled(plan({ now: ict('2026-12-14T03:00') }))).toContainEqual(
      digest,
    );
    expect(
      scheduled(plan({ now: ict('2026-12-14T12:00') })),
    ).not.toContainEqual(digest);
    expect(
      scheduled(
        plan({
          now: ict('2026-12-14T03:00'),
          existingKeys: [
            'digest:2026-12-14:manager-lan',
            'digest:2026-12-14:ctv',
          ],
        }),
      ),
    ).not.toContainEqual(digest);
  });

  it('sends the weekly report from Monday 08:30', () => {
    const report = {
      type: 'WEEKLY_REPORT',
      dedupeKey: 'weekly-report:2026-12-14',
      weekStart: '2026-12-14',
    };

    expect(
      scheduled(plan({ now: ict('2026-12-14T08:29') })),
    ).not.toContainEqual(report);
    expect(scheduled(plan({ now: ict('2026-12-14T08:30') }))).toContainEqual(
      report,
    );
  });

  it('plans no notice that has nobody to go to', () => {
    expect(
      typesOf(plan({ now: ict('2026-12-14T08:30'), members: [] })),
    ).not.toContain('WEEKLY_REPORT');
  });

  it('opens next week every week', () => {
    expect(scheduled(plan({ now: ict('2027-01-05T00:00') }))).toEqual([
      {
        type: 'GENERATE_WEEK',
        dedupeKey: 'generate-week:2027-01-11',
        weekStart: '2027-01-11',
      },
    ]);
    expect(
      plan({
        now: ict('2027-01-05T00:01'),
        existingKeys: ['generate-week:2027-01-11'],
      }),
    ).toEqual([]);
  });

  it('sums up last month on day 1 only after the last evening shift auto-closed', () => {
    const computeMonth = {
      type: 'COMPUTE_MONTH',
      dedupeKey: 'compute-month:2026-12',
      month: '2026-12',
    };

    expect(
      scheduled(plan({ now: ict('2027-01-01T00:00') })),
    ).not.toContainEqual(computeMonth);
    expect(
      scheduled(plan({ now: ict('2027-01-01T01:59') })),
    ).not.toContainEqual(computeMonth);
    expect(scheduled(plan({ now: ict('2027-01-01T02:00') }))).toContainEqual(
      computeMonth,
    );
  });

  it('catches up a missed month compute once, until day 3', () => {
    const computeMonth = {
      type: 'COMPUTE_MONTH',
      dedupeKey: 'compute-month:2026-12',
      month: '2026-12',
    };

    expect(scheduled(plan({ now: ict('2027-01-03T23:59') }))).toContainEqual(
      computeMonth,
    );
    expect(
      scheduled(
        plan({
          now: ict('2027-01-03T23:59'),
          existingKeys: ['compute-month:2026-12'],
        }),
      ),
    ).not.toContainEqual(computeMonth);
    expect(
      scheduled(plan({ now: ict('2027-01-04T00:00') })),
    ).not.toContainEqual(computeMonth);
  });

  it('reads the month compute delay from the settings', () => {
    const settings = { ...SHIFT_SETTING_DEFAULTS, autoCloseAfterMinutes: 90 };

    expect(
      typesOf(plan({ now: ict('2027-01-01T02:29'), settings })),
    ).not.toContain('COMPUTE_MONTH');
    expect(typesOf(plan({ now: ict('2027-01-01T02:30'), settings }))).toContain(
      'COMPUTE_MONTH',
    );
  });

  it('reads the job times from the settings', () => {
    const settings = {
      ...SHIFT_SETTING_DEFAULTS,
      registrationReminderTime: '18:00',
      weeklyReportTime: '09:00',
    };

    expect(
      typesOf(
        plan({ now: ict('2026-12-13T18:00'), members: MEMBERS, settings }),
      ),
    ).toContain('REMIND_REGISTRATION');
    expect(
      typesOf(plan({ now: ict('2026-12-14T08:30'), settings })),
    ).not.toContain('WEEKLY_REPORT');
  });
});
