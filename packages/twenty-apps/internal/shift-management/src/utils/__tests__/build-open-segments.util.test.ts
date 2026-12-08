import { describe, expect, it } from 'vitest';

import { type ShiftRequestRow } from '../../types/shift-request-row';
import { type ShiftRow } from '../../types/shift-row';
import { buildOpenSegments } from '../build-open-segments.util';
import { mergeShiftSettings } from '../merge-shift-settings.util';
import {
  buildRequest,
  buildSegmentRow,
  REQUEST_NOW,
  SUNDAY,
} from './request-fixtures';

const SETTINGS = mergeShiftSettings(null);

const build = ({
  rows,
  leaves = [],
  claims = [],
  templates = [],
  now = REQUEST_NOW,
}: {
  rows: ShiftRow[];
  leaves?: ShiftRequestRow[];
  claims?: ShiftRequestRow[];
  templates?: { id: string; allowedMemberIds: string[] | null }[];
  now?: Date;
}) =>
  buildOpenSegments({
    rows,
    leaves,
    claims,
    templates,
    settings: SETTINGS,
    now,
  });

const LEAVE = buildRequest({ id: 'leave-1' });
const leaveRow = buildSegmentRow({ needsCover: true, requestId: 'leave-1' });
const claimOf = (
  id: string,
  startTime: string,
  endTime: string,
  overrides: Partial<ShiftRequestRow> = {},
) =>
  buildRequest({
    id,
    requestType: 'CLAIM',
    status: 'PENDING',
    requesterId: `member-${id}`,
    parentRequestId: 'leave-1',
    segmentStartTime: startTime,
    segmentEndTime: endTime,
    ...overrides,
  });

describe('buildOpenSegments', () => {
  it('lists the row of a leave open to the team', () => {
    expect(build({ rows: [leaveRow], leaves: [LEAVE] })).toEqual([
      expect.objectContaining({
        shiftId: 'shift-evening',
        rootShiftId: 'shift-evening',
        kind: 'LEAVE',
        leaveRequestId: 'leave-1',
        startTime: '19:00',
        endTime: '24:00',
        holderId: 'member-requester',
        isManagerOnly: false,
        freePieces: [
          {
            startTime: '19:00',
            endTime: '24:00',
            minutes: 300,
            isManagerOnly: false,
          },
        ],
        takenPieces: [],
      }),
    ]);
  });

  it("carries the template's allowed members, empty meaning everyone", () => {
    const [restricted] = build({
      rows: [leaveRow],
      leaves: [LEAVE],
      templates: [{ id: 'template-evening', allowedMemberIds: ['member-a'] }],
    });
    const [open] = build({ rows: [leaveRow], leaves: [LEAVE] });

    expect(restricted.allowedMemberIds).toEqual(['member-a']);
    expect(open.allowedMemberIds).toEqual([]);
  });

  it('keeps a leave asked of one substitute off the list', () => {
    expect(
      build({
        rows: [leaveRow],
        leaves: [{ ...LEAVE, status: 'PENDING', coverMode: 'ARRANGED' }],
      }),
    ).toEqual([]);
  });

  it('cuts pending claims of the leave out of the free hours', () => {
    const [segment] = build({
      rows: [leaveRow],
      leaves: [LEAVE],
      claims: [claimOf('a', '19:00', '22:00')],
    });

    expect(segment.freePieces).toEqual([
      {
        startTime: '22:00',
        endTime: '24:00',
        minutes: 120,
        isManagerOnly: false,
      },
    ]);
    expect(segment.takenPieces).toEqual([
      {
        startTime: '19:00',
        endTime: '22:00',
        memberId: 'member-a',
        isPending: true,
        requestId: 'a',
      },
    ]);
  });

  it('drops a segment whose hours are all claimed', () => {
    expect(
      build({
        rows: [leaveRow],
        leaves: [LEAVE],
        claims: [
          claimOf('a', '19:00', '22:00'),
          claimOf('b', '22:00', '24:00'),
        ],
      }),
    ).toEqual([]);
  });

  it('lists an open piece of an approved leave; a piece under 2h is manager-only', () => {
    const pieces = [
      buildSegmentRow({
        id: 'piece-short',
        memberId: null,
        status: 'OPEN',
        source: 'TAKEOVER',
        needsCover: true,
        requestId: 'leave-1',
        originShiftId: 'shift-evening',
        startTime: '23:00',
        endTime: '24:00',
      }),
    ];
    const [segment] = build({
      rows: pieces,
      leaves: [{ ...LEAVE, status: 'APPROVED' }],
    });

    expect(segment).toMatchObject({
      shiftId: 'piece-short',
      rootShiftId: 'shift-evening',
      kind: 'OPEN',
      leaveRequestId: 'leave-1',
      holderId: 'member-requester',
      freePieces: [
        { startTime: '23:00', endTime: '24:00', isManagerOnly: true },
      ],
    });
  });

  it('makes an UNFILLED row manager-only', () => {
    const [segment] = build({
      rows: [buildSegmentRow({ memberId: null, status: 'UNFILLED' })],
    });

    expect(segment).toMatchObject({
      kind: 'OPEN',
      leaveRequestId: null,
      holderId: null,
      isManagerOnly: true,
    });
  });

  it('makes a segment manager-only inside the cover deadline and drops one that started', () => {
    const rows = [buildSegmentRow({ memberId: null, status: 'OPEN' })];

    expect(
      build({ rows, now: new Date('2026-12-10T17:30:00+07:00') })[0]
        .isManagerOnly,
    ).toBe(true);
    expect(build({ rows, now: new Date('2026-12-10T19:00:00+07:00') })).toEqual(
      [],
    );
  });

  describe('hours given back through registration', () => {
    const cancelled = buildSegmentRow({
      id: 'weekend-cancelled',
      date: SUNDAY,
      source: 'SELF',
      status: 'CANCELLED',
      cancelledAt: '2026-12-09T02:00:00.000Z',
      isLateCancel: true,
    });

    it('lists a cancelled row as free for its whole saved window', () => {
      expect(build({ rows: [cancelled] })).toEqual([
        expect.objectContaining({
          shiftId: 'weekend-cancelled',
          kind: 'FREED',
          holderId: 'member-requester',
          startTime: '19:00',
          endTime: '24:00',
        }),
      ]);
    });

    it('subtracts the takeover rows made from it', () => {
      const takeover = buildSegmentRow({
        id: 'takeover',
        date: SUNDAY,
        memberId: 'member-ctv',
        source: 'TAKEOVER',
        originShiftId: 'weekend-cancelled',
        startTime: '19:00',
        endTime: '22:00',
      });
      const [segment] = build({ rows: [cancelled, takeover] });

      expect(segment.freePieces).toEqual([
        {
          startTime: '22:00',
          endTime: '24:00',
          minutes: 120,
          isManagerOnly: false,
        },
      ]);
      expect(segment.takenPieces).toEqual([
        expect.objectContaining({ memberId: 'member-ctv', isPending: false }),
      ]);
    });

    it('lists a dropped takeover piece until a new piece of the same original row covers it', () => {
      const original = buildSegmentRow({
        status: 'CANCELLED',
        cancelledViaRequest: true,
      });
      const piece = (overrides: Parameters<typeof buildSegmentRow>[0]) =>
        buildSegmentRow({
          source: 'TAKEOVER',
          originShiftId: 'shift-evening',
          ...overrides,
        });
      const dropped = piece({
        id: 'dropped',
        memberId: 'member-ctv',
        endTime: '22:00',
        status: 'CANCELLED',
        cancelledAt: '2026-12-09T02:00:00.000Z',
      });
      const sibling = piece({
        id: 'sibling',
        memberId: 'member-other',
        startTime: '22:00',
      });
      const rows = [original, dropped, sibling];

      expect(build({ rows })).toEqual([
        expect.objectContaining({
          shiftId: 'dropped',
          kind: 'FREED',
          startTime: '19:00',
          endTime: '22:00',
          takenPieces: [],
        }),
      ]);
      expect(
        build({
          rows: [
            ...rows,
            piece({ id: 'claimed', memberId: 'member-new', endTime: '22:00' }),
          ],
        }),
      ).toEqual([]);
    });

    it('drops it once someone registered the slot again', () => {
      const reRegistered = buildSegmentRow({
        id: 'new-registration',
        date: SUNDAY,
        memberId: 'member-other',
        source: 'SELF',
        savedAt: '2026-12-09T02:30:00.000Z',
      });

      expect(build({ rows: [cancelled, reRegistered] })).toEqual([]);
    });

    it('keeps a request cancel off the list', () => {
      expect(
        build({ rows: [{ ...cancelled, cancelledViaRequest: true }] }),
      ).toEqual([]);
    });

    it('lists the tail a shrink gave back, also after a request took the rest', () => {
      const shrunk = buildSegmentRow({
        id: 'night-shrunk',
        date: SUNDAY,
        source: 'SELF',
        startTime: '00:00',
        endTime: '02:00',
        previousStartTime: '00:00',
        previousEndTime: '04:00',
        isLateCancel: true,
      });

      for (const row of [
        shrunk,
        { ...shrunk, status: 'CANCELLED', cancelledViaRequest: true },
      ]) {
        expect(build({ rows: [row] })).toEqual([
          expect.objectContaining({
            kind: 'FREED',
            startTime: '02:00',
            endTime: '04:00',
            startsAt: '2026-12-12T19:00:00.000Z',
          }),
        ]);
      }
    });
  });
});
