import { describe, expect, it } from 'vitest';

import { type ShiftRequestRow } from '../../types/shift-request-row';
import { type ShiftRow } from '../../types/shift-row';
import { mergeShiftSettings } from '../merge-shift-settings.util';
import {
  planRequestApproval,
  type RequestDecision,
} from '../plan-request-approval.util';
import {
  buildRequest,
  buildSegmentRow,
  REQUEST_NOW,
  SUNDAY,
} from './request-fixtures';

const SETTINGS = mergeShiftSettings(null);
const NAMES = new Map<string, string | null>([
  ['member-claimant', 'Lan'],
  ['member-requester', 'Minh'],
]);

const LEAVE = buildRequest({ id: 'leave-1' });
const leaveRow = buildSegmentRow({ needsCover: true, requestId: 'leave-1' });
const CLAIM = buildRequest({
  id: 'claim-1',
  requestType: 'CLAIM',
  status: 'PENDING',
  requesterId: 'member-claimant',
  parentRequestId: 'leave-1',
  coverMode: null,
  segmentStartTime: '19:00',
  segmentEndTime: '22:00',
});

const approve = ({
  request,
  parentLeave = null,
  rows,
  attendance = null,
  now = REQUEST_NOW,
}: {
  request: ShiftRequestRow;
  parentLeave?: ShiftRequestRow | null;
  rows: ShiftRow[];
  attendance?: { checkInAt?: string | null; checkOutAt?: string | null } | null;
  now?: Date;
}) =>
  planRequestApproval({
    request,
    parentLeave,
    rows,
    attendance,
    memberNames: NAMES,
    settings: SETTINGS,
    actorMemberId: 'manager-1',
    reviewNote: null,
    now,
  });

const expectPlan = (decision: RequestDecision) => {
  if (!decision.ok) {
    throw new Error(`Expected a plan, got ${decision.error.message}`);
  }

  return decision;
};

describe('planRequestApproval: a claim on a leave', () => {
  it('splits 19:00-24:00 for a 19:00-22:00 claim and tells the CTV group about 22:00-24:00 (AC-16)', () => {
    const plan = expectPlan(
      approve({ request: CLAIM, parentLeave: LEAVE, rows: [leaveRow] }),
    );

    expect(
      plan.creates.map((draft) => [
        draft.startTime,
        draft.endTime,
        draft.memberId,
        draft.status,
      ]),
    ).toEqual([
      ['19:00', '22:00', 'member-claimant', 'UPCOMING'],
      ['22:00', '24:00', null, 'OPEN'],
    ]);
    expect(
      plan.patches.map((patch) => [patch.entity, patch.id, patch.data.status]),
    ).toEqual([
      ['shift', 'shift-evening', 'CANCELLED'],
      ['shiftRequest', 'claim-1', 'APPROVED'],
      ['shiftRequest', 'leave-1', 'APPROVED'],
    ]);
    expect(plan.touchedDates).toEqual(['2026-12-10']);
    expect(
      plan.notifications.map((notice) => [
        notice.kind,
        notice.recipients,
        notice.includeCtvGroup,
      ]),
    ).toEqual([
      ['REQUEST_DECIDED', ['member-claimant'], false],
      ['LEAVE_COVERED', ['member-requester'], false],
      ['COVER_NEEDED', [], true],
    ]);
    expect(plan.notifications[2]).toMatchObject({
      body: expect.stringContaining('22:00–24:00'),
      link: '#tab=requests&shift=shift-evening',
    });
  });

  it('never plans the cancel-shift notice (spec 6.3)', () => {
    const plan = expectPlan(
      approve({ request: CLAIM, parentLeave: LEAVE, rows: [leaveRow] }),
    );

    expect(plan.notifications.map((notice) => notice.kind)).not.toContain(
      'SHIFT_CANCELLED',
    );
  });

  it('leaves the cancel stamps and the shrink history of the split row alone', () => {
    const shrunkRow = {
      ...leaveRow,
      previousStartTime: '19:00',
      previousEndTime: '24:00',
      endTime: '23:00',
      endsAt: '2026-12-10T16:00:00.000Z',
      isLateCancel: true,
      cancelledAt: '2026-12-08T03:00:00.000Z',
    };
    const plan = expectPlan(
      approve({ request: CLAIM, parentLeave: LEAVE, rows: [shrunkRow] }),
    );

    expect(plan.patches[0].data).toEqual({
      status: 'CANCELLED',
      cancelledViaRequest: true,
      needsCover: false,
    });
  });

  it('finds the open piece a stale claim now falls in after an earlier split', () => {
    const rows = [
      {
        ...leaveRow,
        status: 'CANCELLED',
        cancelledViaRequest: true,
        needsCover: false,
      },
      buildSegmentRow({
        id: 'takeover-a',
        memberId: 'member-a',
        source: 'TAKEOVER',
        requestId: 'claim-a',
        originShiftId: 'shift-evening',
        startTime: '19:00',
        endTime: '21:00',
      }),
      buildSegmentRow({
        id: 'piece-open',
        memberId: null,
        status: 'OPEN',
        source: 'TAKEOVER',
        needsCover: true,
        requestId: 'leave-1',
        originShiftId: 'shift-evening',
        startTime: '21:00',
        endTime: '24:00',
      }),
    ];
    const plan = expectPlan(
      approve({
        request: {
          ...CLAIM,
          segmentStartTime: '22:00',
          segmentEndTime: '24:00',
        },
        parentLeave: { ...LEAVE, status: 'APPROVED' },
        rows,
      }),
    );

    expect(plan.patches[0]).toMatchObject({
      id: 'piece-open',
      data: { status: 'CANCELLED' },
    });
    expect(
      plan.creates.map(
        (draft) => `${draft.startTime}-${draft.endTime}:${draft.status}`,
      ),
    ).toEqual(['21:00-22:00:OPEN', '22:00-24:00:UPCOMING']);
    expect(plan.patches.map((patch) => patch.id)).not.toContain('leave-1');
    expect(plan.notifications.map((notice) => notice.kind)).toContain(
      'COVER_MANAGER_ONLY',
    );
  });

  it('refuses a window that is no longer open', () => {
    const decision = approve({
      request: CLAIM,
      parentLeave: LEAVE,
      rows: [{ ...leaveRow, needsCover: false }],
    });

    expect(decision).toEqual({
      ok: false,
      error: { message: 'This window is no longer open.' },
    });
  });

  it('refuses a window that has started', () => {
    const decision = approve({
      request: CLAIM,
      parentLeave: LEAVE,
      rows: [leaveRow],
      now: new Date('2026-12-10T19:30:00+07:00'),
    });

    expect(!decision.ok && decision.error.message).toBe(
      'This window has already started.',
    );
  });

  it('finishes a claim whose takeover piece landed before its window started', () => {
    const landed = expectPlan(
      approve({ request: CLAIM, parentLeave: LEAVE, rows: [leaveRow] }),
    ).creates;
    const plan = expectPlan(
      approve({
        request: CLAIM,
        parentLeave: LEAVE,
        rows: [
          leaveRow,
          buildSegmentRow({ ...landed[0], id: 'piece-claimant' }),
        ],
        now: new Date('2026-12-10T19:30:00+07:00'),
      }),
    );

    expect(plan.creates).toEqual(
      landed.map((draft) => ({ ...draft, savedAt: expect.any(String) })),
    );
    expect(plan.patches.map((patch) => [patch.id, patch.data.status])).toEqual([
      ['shift-evening', 'CANCELLED'],
      ['claim-1', 'APPROVED'],
      ['leave-1', 'APPROVED'],
    ]);
  });

  it('refuses a claim on a leave that was cancelled', () => {
    const decision = approve({
      request: CLAIM,
      parentLeave: { ...LEAVE, status: 'CANCELLED' },
      rows: [leaveRow],
    });

    expect(!decision.ok && decision.error.message).toBe(
      'This leave request is no longer open for cover.',
    );
  });
});

describe('planRequestApproval: a claim on hours given back', () => {
  const cancelled = buildSegmentRow({
    id: 'weekend-cancelled',
    date: SUNDAY,
    source: 'SELF',
    status: 'CANCELLED',
    cancelledAt: '2026-12-09T02:00:00.000Z',
  });
  const claim = {
    ...CLAIM,
    parentRequestId: null,
    shiftId: 'weekend-cancelled',
  };

  it('creates the takeover row only and leaves the cancelled row as it is', () => {
    const plan = expectPlan(approve({ request: claim, rows: [cancelled] }));

    expect(plan.patches.map((patch) => patch.id)).toEqual(['claim-1']);
    expect(plan.creates).toEqual([
      expect.objectContaining({
        memberId: 'member-claimant',
        startTime: '19:00',
        endTime: '22:00',
        source: 'TAKEOVER',
        originShiftId: 'weekend-cancelled',
        requestId: 'claim-1',
      }),
    ]);
  });

  it('refuses hours another takeover already holds', () => {
    const takeover = buildSegmentRow({
      id: 'takeover',
      date: SUNDAY,
      memberId: 'member-ctv',
      source: 'TAKEOVER',
      originShiftId: 'weekend-cancelled',
      startTime: '21:00',
      endTime: '24:00',
    });

    expect(approve({ request: claim, rows: [cancelled, takeover] }).ok).toBe(
      false,
    );
  });

  describe('the tail a shrink gave back', () => {
    const shrunk = buildSegmentRow({
      id: 'night-shrunk',
      date: SUNDAY,
      source: 'SELF',
      startTime: '00:00',
      endTime: '02:00',
      previousStartTime: '00:00',
      previousEndTime: '04:00',
    });
    const tailClaim = {
      ...CLAIM,
      parentRequestId: null,
      shiftId: 'night-shrunk',
      segmentStartTime: '02:00',
      segmentEndTime: '04:00',
    };

    it('takes over the tail while it is still free', () => {
      const plan = expectPlan(approve({ request: tailClaim, rows: [shrunk] }));

      expect(plan.creates).toEqual([
        expect.objectContaining({
          memberId: 'member-claimant',
          startTime: '02:00',
          endTime: '04:00',
          startsAt: '2026-12-12T19:00:00.000Z',
          originShiftId: 'night-shrunk',
        }),
      ]);
    });

    it('refuses a tail another member already took', () => {
      const tailPiece = buildSegmentRow({
        id: 'tail-piece',
        date: SUNDAY,
        memberId: 'member-ctv',
        source: 'TAKEOVER',
        originShiftId: 'night-shrunk',
        startTime: '02:00',
        endTime: '04:00',
      });

      expect(
        approve({ request: tailClaim, rows: [shrunk, tailPiece] }),
      ).toEqual({
        ok: false,
        error: { message: 'This window is no longer open.' },
      });
    });
  });
});

describe('planRequestApproval: a leave', () => {
  it('splits an arranged leave for its substitute and tells both members', () => {
    const plan = expectPlan(
      approve({
        request: {
          ...LEAVE,
          status: 'PENDING',
          coverMode: 'ARRANGED',
          substituteMemberId: 'member-claimant',
          segmentStartTime: '19:00',
          segmentEndTime: '24:00',
        },
        rows: [leaveRow],
      }),
    );

    expect(plan.creates).toEqual([
      expect.objectContaining({
        memberId: 'member-claimant',
        requestId: 'leave-1',
      }),
    ]);
    expect(plan.notifications).toEqual([
      expect.objectContaining({
        kind: 'REQUEST_DECIDED',
        recipients: ['member-requester', 'member-claimant'],
      }),
    ]);
  });

  it('opens the whole row to the team when a leave nobody took is approved', () => {
    const plan = expectPlan(approve({ request: LEAVE, rows: [leaveRow] }));

    expect(plan.creates).toEqual([
      expect.objectContaining({
        memberId: null,
        status: 'OPEN',
        requestId: 'leave-1',
      }),
    ]);
    expect(plan.notifications.map((notice) => notice.kind)).toEqual([
      'REQUEST_DECIDED',
      'COVER_NEEDED',
    ]);
  });

  it('refuses a shift that has started', () => {
    const decision = approve({
      request: LEAVE,
      rows: [leaveRow],
      now: new Date('2026-12-10T19:30:00+07:00'),
    });

    expect(!decision.ok && decision.error.message).toBe(
      'This shift has already started.',
    );
  });

  it('finishes an arranged leave whose pieces landed before it started', () => {
    const arranged = {
      ...LEAVE,
      status: 'PENDING',
      coverMode: 'ARRANGED',
      substituteMemberId: 'member-claimant',
      segmentStartTime: '19:00',
      segmentEndTime: '22:00',
    };
    const landed = expectPlan(
      approve({ request: arranged, rows: [leaveRow] }),
    ).creates;
    const plan = expectPlan(
      approve({
        request: arranged,
        rows: [
          leaveRow,
          buildSegmentRow({ ...landed[0], id: 'piece-substitute' }),
        ],
        now: new Date('2026-12-10T19:30:00+07:00'),
      }),
    );

    expect(plan.creates).toEqual(
      landed.map((draft) => ({ ...draft, savedAt: expect.any(String) })),
    );
    expect(plan.patches.map((patch) => [patch.id, patch.data.status])).toEqual([
      ['shift-evening', 'CANCELLED'],
      ['leave-1', 'APPROVED'],
    ]);
  });
});

describe('planRequestApproval: a swap', () => {
  const ownRow = buildSegmentRow({ id: 'own', source: 'FIXED' });
  const otherRow = buildSegmentRow({
    id: 'other',
    date: SUNDAY,
    memberId: 'member-claimant',
    source: 'SELF',
  });
  const swap = buildRequest({
    id: 'swap-1',
    requestType: 'SWAP',
    status: 'PENDING',
    shiftId: 'own',
    swapShiftId: 'other',
    substituteMemberId: 'member-claimant',
  });

  it('exchanges the holders and keeps each row source', () => {
    const plan = expectPlan(
      approve({ request: swap, rows: [ownRow, otherRow] }),
    );

    expect(
      plan.patches.slice(0, 2).map((patch) => [patch.id, patch.data]),
    ).toEqual([
      ['own', { memberId: 'member-claimant' }],
      ['other', { memberId: 'member-requester' }],
    ]);
    expect(plan.creates).toEqual([]);
    expect(plan.touchedDates).toEqual(['2026-12-10', SUNDAY]);
  });

  describe('a retry after a run cut off midway', () => {
    const swappedOwn = { ...ownRow, memberId: 'member-claimant' };
    const swappedOther = { ...otherRow, memberId: 'member-requester' };

    it('writes only the holder change that did not land', () => {
      for (const [rows, expected] of [
        [[swappedOwn, otherRow], [['other', { memberId: 'member-requester' }]]],
        [[ownRow, swappedOther], [['own', { memberId: 'member-claimant' }]]],
        [[swappedOwn, swappedOther], []],
      ] as const) {
        const plan = expectPlan(approve({ request: swap, rows: [...rows] }));

        expect(
          plan.patches
            .filter((patch) => patch.entity === 'shift')
            .map((patch) => [patch.id, patch.data]),
        ).toEqual(expected);
        expect(plan.patches[plan.patches.length - 1].data).toMatchObject({
          status: 'APPROVED',
        });
      }
    });

    it('finishes the swap when the side that landed has already started', () => {
      const plan = expectPlan(
        approve({
          request: swap,
          rows: [{ ...swappedOwn, status: 'IN_PROGRESS' }, otherRow],
        }),
      );

      expect(
        plan.patches
          .filter((patch) => patch.entity === 'shift')
          .map((patch) => patch.id),
      ).toEqual(['other']);
    });

    it('finishes the swap when the side still to write has started since', () => {
      const plan = expectPlan(
        approve({
          request: swap,
          rows: [swappedOwn, { ...otherRow, status: 'IN_PROGRESS' }],
          now: new Date('2026-12-13T19:30:00+07:00'),
        }),
      );

      expect(
        plan.patches
          .filter((patch) => patch.entity === 'shift')
          .map((patch) => [patch.id, patch.data]),
      ).toEqual([['other', { memberId: 'member-requester' }]]);
    });

    it('refuses when the side still to write was already worked by its holder', () => {
      expect(
        approve({
          request: swap,
          rows: [
            swappedOwn,
            {
              ...otherRow,
              status: 'IN_PROGRESS',
              checkInAt: '2026-12-13T12:00:00.000Z',
            },
          ],
          now: new Date('2026-12-13T19:30:00+07:00'),
        }),
      ).toEqual({
        ok: false,
        error: { message: 'The shifts changed since the request was sent.' },
      });
    });
  });

  it('refuses when a row changed hands since the request', () => {
    expect(
      approve({
        request: swap,
        rows: [ownRow, { ...otherRow, memberId: 'member-x' }],
      }),
    ).toEqual({
      ok: false,
      error: { message: 'The shifts changed since the request was sent.' },
    });
  });

  it.each([
    ['needs cover', { needsCover: true }],
    ['was cancelled late', { isLateCancel: true }],
    ['was shortened', { previousEndTime: '24:00' }],
    ['had its start moved', { previousStartTime: '18:00' }],
  ])('refuses when a row %s since the request', (_label, flags) => {
    for (const rows of [
      [{ ...ownRow, ...flags }, otherRow],
      [ownRow, { ...otherRow, ...flags }],
    ]) {
      expect(approve({ request: swap, rows })).toEqual({
        ok: false,
        error: {
          message:
            'A shift that needs cover, was shortened or was cancelled late cannot be swapped.',
        },
      });
    }
  });
});

describe('planRequestApproval: an attendance fix', () => {
  const AFTER_THE_SHIFT = new Date('2026-12-11T10:00:00+07:00');
  const autoClosed = buildSegmentRow({
    status: 'AUTO_CLOSED',
    checkInAt: new Date('2026-12-10T19:02:00+07:00').toISOString(),
    workingMinutes: 0,
  });
  const fix = buildRequest({
    id: 'fix-1',
    requestType: 'ATTENDANCE_FIX',
    status: 'PENDING',
    proposedCheckOutAt: '2026-12-10T17:00:00.000Z',
  });

  it('completes a 19:00-24:00 shift checked in 19:02 with 5h once out is 24:00 (AC-15)', () => {
    const plan = expectPlan(
      approve({ request: fix, rows: [autoClosed], now: AFTER_THE_SHIFT }),
    );

    expect(plan.patches[0].data).toMatchObject({
      status: 'COMPLETED',
      workingMinutes: 300,
      checkOutAt: '2026-12-10T17:00:00.000Z',
      isManuallyEdited: true,
      attendanceSource: 'MANUAL',
    });
    expect(plan.patches[1].data).toMatchObject({
      status: 'APPROVED',
      reviewerId: 'manager-1',
    });
  });

  it('takes the manager punches over the proposal', () => {
    const plan = expectPlan(
      approve({
        request: fix,
        rows: [autoClosed],
        attendance: { checkOutAt: '2026-12-10T16:00:00.000Z' },
        now: AFTER_THE_SHIFT,
      }),
    );

    expect(plan.patches[0].data).toMatchObject({
      checkOutAt: '2026-12-10T16:00:00.000Z',
      workingMinutes: 240,
    });
  });
});
