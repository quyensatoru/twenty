import { describe, expect, it } from 'vitest';

import { type RequestDecision } from '../plan-request-approval.util';
import {
  planRequestCancel,
  planRequestRejection,
  planSubstituteDecline,
} from '../plan-request-withdrawal.util';
import { buildRequest, buildSegmentRow, REQUEST_NOW } from './request-fixtures';

const LEAVE = buildRequest({ id: 'leave-1' });
const leaveRow = buildSegmentRow({ needsCover: true, requestId: 'leave-1' });

const expectPlan = (decision: RequestDecision) => {
  if (!decision.ok) {
    throw new Error(`Expected a plan, got ${decision.error.message}`);
  }

  return decision;
};

describe('planRequestRejection', () => {
  it('hands a rejected leave back to its holder and rejects its pending claims', () => {
    const plan = planRequestRejection({
      request: LEAVE,
      shift: leaveRow,
      rows: [leaveRow],
      childClaims: [
        buildRequest({
          id: 'claim-1',
          requestType: 'CLAIM',
          status: 'PENDING',
          requesterId: 'member-claimant',
          parentRequestId: 'leave-1',
        }),
      ],
      actorMemberId: 'manager-1',
      reviewNote: 'Không đủ người',
      now: REQUEST_NOW,
    });

    expect(
      plan.patches.map((patch) => [patch.entity, patch.id, patch.data]),
    ).toEqual([
      [
        'shiftRequest',
        'leave-1',
        expect.objectContaining({
          status: 'REJECTED',
          reviewNote: 'Không đủ người',
        }),
      ],
      ['shift', 'shift-evening', { needsCover: false }],
      [
        'shiftRequest',
        'claim-1',
        expect.objectContaining({ status: 'REJECTED' }),
      ],
    ]);
    expect(plan.notifications.map((notice) => notice.recipients)).toEqual([
      ['member-requester'],
      ['member-claimant'],
    ]);
  });

  it('touches no shift when a swap is rejected', () => {
    const plan = planRequestRejection({
      request: buildRequest({ requestType: 'SWAP', status: 'PENDING' }),
      shift: leaveRow,
      rows: [leaveRow],
      childClaims: [],
      actorMemberId: 'manager-1',
      reviewNote: null,
      now: REQUEST_NOW,
    });

    expect(plan.patches.map((patch) => patch.entity)).toEqual(['shiftRequest']);
    expect(plan.touchedDates).toEqual([]);
  });
});

describe('planRequestCancel', () => {
  it('cancels a pending claim and nothing else', () => {
    const plan = expectPlan(
      planRequestCancel({
        request: buildRequest({ requestType: 'CLAIM', status: 'PENDING' }),
        rows: [],
        childClaims: [],
        requesterName: 'Minh',
        now: REQUEST_NOW,
      }),
    );

    expect(plan.patches.map((patch) => patch.data)).toEqual([
      { status: 'CANCELLED' },
    ]);
    expect(plan.notifications).toEqual([]);
  });

  it('refuses an approved claim', () => {
    expect(
      planRequestCancel({
        request: buildRequest({ requestType: 'CLAIM', status: 'APPROVED' }),
        rows: [],
        childClaims: [],
        requesterName: null,
        now: REQUEST_NOW,
      }),
    ).toEqual({
      ok: false,
      error: { message: 'This request can no longer be cancelled.' },
    });
  });

  describe('a request whose approval run was cut off midway', () => {
    const claim = buildRequest({
      id: 'claim-1',
      requestType: 'CLAIM',
      status: 'PENDING',
      requesterId: 'member-claimant',
      parentRequestId: 'leave-1',
      segmentStartTime: '19:00',
      segmentEndTime: '22:00',
    });
    const claimPiece = buildSegmentRow({
      id: 'takeover',
      memberId: 'member-claimant',
      source: 'TAKEOVER',
      requestId: 'claim-1',
      originShiftId: 'shift-evening',
      startTime: '19:00',
      endTime: '22:00',
    });
    const swap = buildRequest({
      id: 'swap-1',
      requestType: 'SWAP',
      status: 'PENDING',
      shiftId: 'own',
      swapShiftId: 'other',
      substituteMemberId: 'member-claimant',
    });
    const refusal = {
      ok: false,
      error: {
        message:
          'This request was partly carried out. Ask a manager to approve it to finish.',
      },
    };

    it.each([
      ['its takeover piece landed', [leaveRow, claimPiece]],
      [
        'the row was split too',
        [
          { ...leaveRow, status: 'CANCELLED', cancelledViaRequest: true },
          claimPiece,
        ],
      ],
    ])('refuses a claim once %s', (_label, rows) => {
      expect(
        planRequestCancel({
          request: claim,
          rows,
          childClaims: [],
          requesterName: null,
          now: REQUEST_NOW,
        }),
      ).toEqual(refusal);
    });

    it('refuses a swap once one holder was exchanged', () => {
      expect(
        planRequestCancel({
          request: swap,
          rows: [
            buildSegmentRow({ id: 'own', memberId: 'member-claimant' }),
            buildSegmentRow({ id: 'other', memberId: 'member-claimant' }),
          ],
          childClaims: [],
          requesterName: null,
          now: REQUEST_NOW,
        }),
      ).toEqual(refusal);
    });

    it('takes back the pieces a leave approval wrote before its row was split', () => {
      const plan = expectPlan(
        planRequestCancel({
          request: {
            ...LEAVE,
            status: 'PENDING',
            substituteMemberId: 'member-claimant',
          },
          rows: [
            leaveRow,
            buildSegmentRow({
              id: 'piece-substitute',
              memberId: 'member-claimant',
              source: 'TAKEOVER',
              requestId: 'leave-1',
              originShiftId: 'shift-evening',
              startTime: '19:00',
              endTime: '22:00',
            }),
            buildSegmentRow({
              id: 'other-day',
              memberId: 'member-claimant',
              requestId: 'leave-1',
              date: '2026-12-11',
            }),
          ],
          childClaims: [],
          requesterName: 'Minh',
          now: REQUEST_NOW,
        }),
      );

      expect(plan.patches.map((patch) => [patch.id, patch.data])).toEqual([
        ['shift-evening', { needsCover: false }],
        [
          'piece-substitute',
          { status: 'CANCELLED', cancelledViaRequest: true, needsCover: false },
        ],
        ['leave-1', { status: 'CANCELLED' }],
      ]);
    });
  });

  describe('a covered leave (edge 14)', () => {
    const splitRows = [
      {
        ...leaveRow,
        status: 'CANCELLED',
        cancelledViaRequest: true,
        needsCover: false,
      },
      buildSegmentRow({
        id: 'takeover',
        memberId: 'member-claimant',
        source: 'TAKEOVER',
        requestId: 'claim-1',
        originShiftId: 'shift-evening',
        startTime: '19:00',
        endTime: '22:00',
      }),
      buildSegmentRow({
        id: 'piece-open',
        memberId: null,
        status: 'OPEN',
        source: 'TAKEOVER',
        needsCover: true,
        requestId: 'leave-1',
        originShiftId: 'shift-evening',
        startTime: '22:00',
        endTime: '24:00',
      }),
    ];
    const claims = [
      buildRequest({
        id: 'claim-1',
        requestType: 'CLAIM',
        status: 'APPROVED',
        requesterId: 'member-claimant',
        parentRequestId: 'leave-1',
      }),
      buildRequest({
        id: 'claim-2',
        requestType: 'CLAIM',
        status: 'PENDING',
        requesterId: 'member-late',
        parentRequestId: 'leave-1',
      }),
    ];

    it('gives the row back, cancels every piece and claim, and tells the substitutes', () => {
      const plan = expectPlan(
        planRequestCancel({
          request: { ...LEAVE, status: 'APPROVED' },
          rows: splitRows,
          childClaims: claims,
          requesterName: 'Minh',
          now: REQUEST_NOW,
        }),
      );

      expect(plan.patches.map((patch) => [patch.id, patch.data])).toEqual([
        [
          'shift-evening',
          {
            memberId: 'member-requester',
            status: 'UPCOMING',
            cancelledViaRequest: false,
            needsCover: false,
          },
        ],
        [
          'takeover',
          { status: 'CANCELLED', cancelledViaRequest: true, needsCover: false },
        ],
        [
          'piece-open',
          { status: 'CANCELLED', cancelledViaRequest: true, needsCover: false },
        ],
        ['claim-1', { status: 'CANCELLED' }],
        ['claim-2', { status: 'CANCELLED' }],
        ['leave-1', { status: 'CANCELLED' }],
      ]);
      expect(plan.notifications).toEqual([
        expect.objectContaining({
          kind: 'LEAVE_CANCELLED',
          recipients: ['member-claimant', 'member-late'],
        }),
        expect.objectContaining({
          kind: 'LEAVE_CANCELLED',
          recipients: 'MANAGERS',
        }),
      ]);
      expect(plan.notifications.map((notice) => notice.kind)).not.toContain(
        'SHIFT_CANCELLED',
      );
    });

    it("also takes back a piece the substitute left again, with that leave's claims", () => {
      // B (member-claimant) holds 19-22, then files leave-2 on it; C claims
      // 19-21 of that, 21-22 is open.
      const rows = [
        splitRows[0],
        {
          ...splitRows[1],
          status: 'CANCELLED',
          cancelledViaRequest: true,
          requestId: 'leave-2',
        },
        splitRows[2],
        buildSegmentRow({
          id: 'piece-c',
          memberId: 'member-c',
          source: 'TAKEOVER',
          requestId: 'claim-c',
          originShiftId: 'shift-evening',
          startTime: '19:00',
          endTime: '21:00',
        }),
        buildSegmentRow({
          id: 'piece-open-2',
          memberId: null,
          status: 'OPEN',
          source: 'TAKEOVER',
          needsCover: true,
          requestId: 'leave-2',
          originShiftId: 'shift-evening',
          startTime: '21:00',
          endTime: '22:00',
        }),
      ];
      const pieceRequests = [
        buildRequest({
          id: 'leave-2',
          status: 'APPROVED',
          requesterId: 'member-claimant',
          shiftId: 'takeover',
        }),
        buildRequest({
          id: 'claim-c',
          requestType: 'CLAIM',
          status: 'APPROVED',
          requesterId: 'member-c',
          parentRequestId: 'leave-2',
        }),
      ];

      const plan = expectPlan(
        planRequestCancel({
          request: { ...LEAVE, status: 'APPROVED' },
          rows,
          childClaims: [claims[0]],
          pieceRequests,
          requesterName: 'Minh',
          now: REQUEST_NOW,
        }),
      );

      expect(plan.patches.map((patch) => patch.id)).toEqual([
        'shift-evening',
        'piece-open',
        'piece-c',
        'piece-open-2',
        'claim-1',
        'leave-2',
        'claim-c',
        'leave-1',
      ]);
      expect(plan.notifications[0]).toMatchObject({
        recipients: ['member-claimant', 'member-c'],
      });
    });

    it('only clears the cover flag of a leave nobody took yet', () => {
      const plan = expectPlan(
        planRequestCancel({
          request: LEAVE,
          rows: [leaveRow],
          childClaims: [],
          requesterName: 'Minh',
          now: REQUEST_NOW,
        }),
      );

      expect(plan.patches.map((patch) => [patch.id, patch.data])).toEqual([
        ['shift-evening', { needsCover: false }],
        ['leave-1', { status: 'CANCELLED' }],
      ]);
    });

    it('keeps a row the member dropped in registration dropped, with its late cancel', () => {
      const droppedRow = {
        ...leaveRow,
        status: 'CANCELLED',
        cancelledViaRequest: false,
        cancelledAt: '2026-12-09T02:00:00.000Z',
        isLateCancel: true,
      };
      const plan = expectPlan(
        planRequestCancel({
          request: LEAVE,
          rows: [droppedRow],
          childClaims: [claims[1]],
          requesterName: 'Minh',
          now: REQUEST_NOW,
        }),
      );

      expect(plan.patches.map((patch) => [patch.id, patch.data])).toEqual([
        ['shift-evening', { needsCover: false }],
        ['claim-2', { status: 'CANCELLED' }],
        ['leave-1', { status: 'CANCELLED' }],
      ]);
    });

    it('refuses once the shift has started', () => {
      const decision = planRequestCancel({
        request: { ...LEAVE, status: 'APPROVED' },
        rows: splitRows,
        childClaims: claims,
        requesterName: 'Minh',
        now: new Date('2026-12-10T19:05:00+07:00'),
      });

      expect(!decision.ok && decision.error.message).toBe(
        'This shift has already started.',
      );
    });
  });
});

describe('planSubstituteDecline (edge 13)', () => {
  it('opens the leave to the team and tells the requester and the CTV group', () => {
    const plan = planSubstituteDecline({
      leave: {
        ...LEAVE,
        status: 'PENDING',
        coverMode: 'ARRANGED',
        substituteMemberId: 'member-claimant',
        segmentStartTime: '19:00',
        segmentEndTime: '24:00',
      },
      shift: leaveRow,
      substituteName: 'Lan',
      takeoverMinHours: 2,
    });

    expect(plan.patches[0].data).toEqual({
      status: 'OPEN_FOR_COVER',
      coverMode: 'OPEN_TEAM',
      substituteMemberId: null,
      segmentStartTime: null,
      segmentEndTime: null,
      warnings: [],
    });
    expect(
      plan.notifications.map((notice) => [
        notice.kind,
        notice.recipients,
        notice.includeCtvGroup,
      ]),
    ).toEqual([
      ['SUBSTITUTE_DECLINED', ['member-requester'], false],
      ['COVER_NEEDED', [], true],
    ]);
  });
});
