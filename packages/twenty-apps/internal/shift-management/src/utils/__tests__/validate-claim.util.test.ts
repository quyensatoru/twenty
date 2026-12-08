import { describe, expect, it } from 'vitest';

import viCatalog from '../../../locales/vi-VN.json';
import { type ShiftRow } from '../../types/shift-row';
import { mergeShiftSettings } from '../merge-shift-settings.util';
import {
  type ClaimSegment,
  isClaimBeatenByEarlierClaim,
  validateClaim,
} from '../validate-claim.util';
import {
  buildRequest,
  buildSegmentRow,
  renderMessage,
  REQUEST_NOW,
  SUNDAY,
  THURSDAY,
} from './request-fixtures';

const SETTINGS = mergeShiftSettings(null);
const CLAIMANT = { memberId: 'member-claimant', isManager: false };

const EVENING: ClaimSegment = {
  shiftId: 'shift-evening',
  date: THURSDAY,
  startTime: '19:00',
  endTime: '24:00',
  startsAt: '2026-12-10T12:00:00.000Z',
  holderId: 'member-requester',
  isManagerOnly: false,
  allowedMemberIds: [],
};

const validate = ({
  segment = EVENING,
  window,
  claimant = CLAIMANT,
  claimantRows = [],
  otherClaims = [],
}: {
  segment?: ClaimSegment;
  window: { startTime: unknown; endTime: unknown };
  claimant?: { memberId: string; isManager: boolean };
  claimantRows?: ShiftRow[];
  otherClaims?: { startTime: string; endTime: string }[];
}) =>
  validateClaim({
    segment,
    window,
    claimant,
    claimantRows,
    otherClaims,
    settings: SETTINGS,
    now: REQUEST_NOW,
  });

describe('validateClaim', () => {
  it('accepts 19:00-22:00 of an evening shift and resolves its instants', () => {
    const result = validate({
      window: { startTime: '19:00', endTime: '22:00' },
    });

    expect(result).toEqual({
      ok: true,
      warnings: [],
      window: {
        startTime: '19:00',
        endTime: '22:00',
        startsAt: '2026-12-10T12:00:00.000Z',
        endsAt: '2026-12-10T15:00:00.000Z',
      },
    });
  });

  it('accepts a window ending at midnight as 24:00', () => {
    const result = validate({
      window: { startTime: '22:00', endTime: '24:00' },
    });

    expect(result.ok && result.window).toMatchObject({
      endTime: '24:00',
      endsAt: '2026-12-10T17:00:00.000Z',
    });
  });

  it('refuses a 1h window (AC-17)', () => {
    const result = validate({
      window: { startTime: '19:00', endTime: '20:00' },
    });

    expect(result).toEqual({
      ok: false,
      error: { message: 'Take at least {hours}h.', values: { hours: 2 } },
      warnings: [],
    });
    expect(!result.ok && renderMessage(viCatalog, result.error)).toBe(
      'Nhận tối thiểu 2h.',
    );
  });

  it('lets a manager assign a 1h piece', () => {
    expect(
      validate({
        window: { startTime: '19:00', endTime: '20:00' },
        claimant: { memberId: 'manager-1', isManager: true },
      }).ok,
    ).toBe(true);
  });

  it.each([
    ['half hours', '19:30', '21:30', 'Pick whole hours.'],
    [
      'outside the shift',
      '18:00',
      '21:00',
      'The window must be inside the open part of the shift.',
    ],
    [
      'past the end',
      '22:00',
      '01:00',
      'The window must be inside the open part of the shift.',
    ],
    [
      'empty',
      '20:00',
      '20:00',
      'The window must be inside the open part of the shift.',
    ],
    ['not a time', '7pm', '22:00', 'Pick a start and an end time.'],
  ])('refuses a window %s', (_label, startTime, endTime, message) => {
    const result = validate({ window: { startTime, endTime } });

    expect(!result.ok && result.error.message).toBe(message);
  });

  it('refuses the member who gave the hours up', () => {
    const result = validate({
      window: { startTime: '19:00', endTime: '22:00' },
      claimant: { memberId: 'member-requester', isManager: false },
    });

    expect(!result.ok && result.error.message).toBe(
      'You cannot take over your own shift.',
    );
  });

  it('keeps a manager-only segment from the team', () => {
    const result = validate({
      segment: { ...EVENING, isManagerOnly: true },
      window: { startTime: '19:00', endTime: '22:00' },
    });

    expect(!result.ok && result.error.message).toBe(
      'Only a manager can assign this piece.',
    );
  });

  describe('a template limited to some members (AC-6)', () => {
    const limited = { ...EVENING, allowedMemberIds: ['member-allowed'] };
    const window = { startTime: '19:00', endTime: '22:00' };

    it('refuses a CS outside the list', () => {
      const result = validate({ segment: limited, window });

      expect(!result.ok && result.error.message).toBe(
        'This shift is limited to its allowed members.',
      );
    });

    it('accepts a CS on the list, and a manager assigning anyone', () => {
      expect(
        validate({
          segment: limited,
          window,
          claimant: { memberId: 'member-allowed', isManager: false },
        }).ok,
      ).toBe(true);
      expect(
        validate({
          segment: limited,
          window,
          claimant: { memberId: 'member-claimant', isManager: true },
        }).ok,
      ).toBe(true);
    });
  });

  it('refuses a window that has already started', () => {
    const result = validateClaim({
      segment: EVENING,
      window: { startTime: '19:00', endTime: '22:00' },
      claimant: CLAIMANT,
      claimantRows: [],
      otherClaims: [],
      settings: SETTINGS,
      now: new Date('2026-12-10T19:30:00+07:00'),
    });

    expect(!result.ok && result.error.message).toBe(
      'This window has already started.',
    );
  });

  it('refuses a window overlapping another claim (edge 15)', () => {
    const result = validate({
      window: { startTime: '21:00', endTime: '24:00' },
      otherClaims: [{ startTime: '19:00', endTime: '22:00' }],
    });

    expect(result).toEqual({
      ok: false,
      error: { message: 'This window was just claimed.' },
      warnings: [],
    });
    expect(!result.ok && renderMessage(viCatalog, result.error)).toBe(
      'Khung này vừa có người nhận.',
    );
  });

  it('accepts the window right after another claim', () => {
    expect(
      validate({
        window: { startTime: '22:00', endTime: '24:00' },
        otherClaims: [{ startTime: '19:00', endTime: '22:00' }],
      }).ok,
    ).toBe(true);
  });

  it('warns about 8h on duty when the claim follows the own Sunday 00:00-04:00 (AC-18)', () => {
    const ownNight = buildSegmentRow({
      id: 'own-night',
      date: SUNDAY,
      startTime: '00:00',
      endTime: '04:00',
      memberId: 'member-claimant',
      source: 'SELF',
    });
    const result = validate({
      segment: {
        shiftId: 'shift-sunday-morning',
        date: SUNDAY,
        startTime: '04:00',
        endTime: '08:00',
        startsAt: '2026-12-12T21:00:00.000Z',
        holderId: 'member-requester',
        isManagerOnly: false,
        allowedMemberIds: [],
      },
      window: { startTime: '04:00', endTime: '08:00' },
      claimantRows: [ownNight],
    });

    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([
      { message: 'On duty {hours}h in a row', values: { hours: 8 } },
    ]);
    expect(renderMessage(viCatalog, result.warnings[0])).toBe(
      'Trực 8h liên tục',
    );
  });

  it('chains every touching own row into the run', () => {
    const rows = [
      buildSegmentRow({
        id: 'afternoon',
        startTime: '14:00',
        endTime: '19:00',
        memberId: 'member-claimant',
      }),
      buildSegmentRow({
        id: 'morning',
        startTime: '09:00',
        endTime: '14:00',
        memberId: 'member-claimant',
      }),
    ];
    const result = validate({
      window: { startTime: '19:00', endTime: '22:00' },
      claimantRows: rows,
    });

    expect(result.warnings).toEqual([
      { message: 'On duty {hours}h in a row', values: { hours: 13 } },
    ]);
  });

  it('ignores a cancelled own row and other members rows', () => {
    const result = validate({
      window: { startTime: '19:00', endTime: '22:00' },
      claimantRows: [
        buildSegmentRow({
          id: 'cancelled',
          startTime: '14:00',
          endTime: '19:00',
          memberId: 'member-claimant',
          status: 'CANCELLED',
        }),
        buildSegmentRow({
          id: 'someone-else',
          startTime: '14:00',
          endTime: '19:00',
          memberId: 'member-other',
        }),
      ],
    });

    expect(result.warnings).toEqual([]);
  });

  it('warns about an overlap with an own row', () => {
    const result = validate({
      window: { startTime: '19:00', endTime: '22:00' },
      claimantRows: [
        buildSegmentRow({
          id: 'own-overlap',
          startTime: '20:00',
          endTime: '23:00',
          memberId: 'member-claimant',
          source: 'OT',
        }),
      ],
    });

    expect(result.warnings).toContainEqual({
      message: 'Overlaps your shift on {date} {startTime}–{endTime}.',
      values: { date: '10/12', startTime: '20:00', endTime: '23:00' },
    });
  });

  it('warns when a weekend claim goes past the weekend maximum', () => {
    const weekendRows = ['2026-12-12', '2026-12-12', SUNDAY].map(
      (date, index) =>
        buildSegmentRow({
          id: `weekend-${index}`,
          date,
          startTime: index === 1 ? '08:00' : '14:00',
          endTime: index === 1 ? '12:00' : '18:00',
          memberId: 'member-claimant',
          source: 'SELF',
        }),
    );
    const result = validate({
      segment: {
        ...EVENING,
        date: SUNDAY,
        startsAt: '2026-12-13T12:00:00.000Z',
      },
      window: { startTime: '19:00', endTime: '22:00' },
      claimantRows: weekendRows,
    });

    expect(result.warnings).toEqual([
      {
        message: 'More than {maximum} weekend shifts this week.',
        values: { maximum: 3 },
      },
    ]);
  });
});

describe('isClaimBeatenByEarlierClaim', () => {
  const claim = buildRequest({
    id: 'claim-b',
    requestType: 'CLAIM',
    status: 'PENDING',
    segmentStartTime: '20:00',
    segmentEndTime: '23:00',
    createdAt: '2026-12-09T03:00:01.000Z',
  });

  it('loses to an overlapping claim saved first', () => {
    expect(
      isClaimBeatenByEarlierClaim({
        claim,
        others: [
          claim,
          buildRequest({
            id: 'claim-a',
            requestType: 'CLAIM',
            status: 'PENDING',
            segmentStartTime: '19:00',
            segmentEndTime: '22:00',
            createdAt: '2026-12-09T03:00:00.000Z',
          }),
        ],
        segment: EVENING,
      }),
    ).toBe(true);
  });

  it('wins against an overlapping claim saved later, and breaks a tie by id', () => {
    const later = buildRequest({
      id: 'claim-c',
      requestType: 'CLAIM',
      segmentStartTime: '19:00',
      segmentEndTime: '22:00',
      createdAt: '2026-12-09T03:00:02.000Z',
    });
    const sameMoment = { ...later, id: 'claim-z', createdAt: claim.createdAt };

    expect(
      isClaimBeatenByEarlierClaim({
        claim,
        others: [later, sameMoment],
        segment: EVENING,
      }),
    ).toBe(false);
    expect(
      isClaimBeatenByEarlierClaim({
        claim: sameMoment,
        others: [claim],
        segment: EVENING,
      }),
    ).toBe(true);
  });

  it('ignores a claim on other hours', () => {
    expect(
      isClaimBeatenByEarlierClaim({
        claim,
        others: [
          buildRequest({
            id: 'claim-a',
            segmentStartTime: '23:00',
            segmentEndTime: '24:00',
            createdAt: '2026-12-09T02:00:00.000Z',
          }),
        ],
        segment: EVENING,
      }),
    ).toBe(false);
  });
});
