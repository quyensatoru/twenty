import { describe, expect, it } from 'vitest';

import viCatalog from '../../../locales/vi-VN.json';
import { readRequestsQuery } from '../read-requests-query.util';
import {
  buildLeaveHoursWarning,
  checkNoOpenRequest,
  readCreatableRequestType,
  validateAttendanceFixRequest,
  validateLeaveRequest,
  validateSwapRequest,
} from '../validate-request-create.util';
import {
  buildSegmentRow,
  renderMessage,
  REQUEST_NOW,
} from './request-fixtures';

const OWN_ROW = buildSegmentRow();

describe('readCreatableRequestType', () => {
  it('accepts leave, swap and attendance fix, never a claim', () => {
    expect(
      ['LEAVE', 'SWAP', 'ATTENDANCE_FIX', 'CLAIM', 1].map(
        readCreatableRequestType,
      ),
    ).toEqual(['LEAVE', 'SWAP', 'ATTENDANCE_FIX', null, null]);
  });
});

describe('checkNoOpenRequest', () => {
  const pending = (requestType: string) => ({ requestType });

  it('refuses a second attendance fix with its own translated reason', () => {
    const check = checkNoOpenRequest({
      type: 'ATTENDANCE_FIX',
      openRequests: [pending('ATTENDANCE_FIX')],
    });

    expect(check.ok).toBe(false);
    expect(!check.ok && renderMessage(viCatalog, check.error)).toBe(
      'Chấm công bù cho ca này đang chờ duyệt.',
    );
  });

  it('refuses any request on a shift that already has a pending leave', () => {
    const check = checkNoOpenRequest({
      type: 'ATTENDANCE_FIX',
      openRequests: [pending('LEAVE')],
    });

    expect(!check.ok && check.error.message).toBe(
      'This shift already has a pending request.',
    );
  });

  it('lets a request through when only claims are open', () => {
    expect(
      checkNoOpenRequest({
        type: 'ATTENDANCE_FIX',
        openRequests: [pending('CLAIM')],
      }),
    ).toEqual({ ok: true });
  });
});

describe('validateLeaveRequest', () => {
  const validate = (
    overrides: Partial<Parameters<typeof validateLeaveRequest>[0]> = {},
  ) =>
    validateLeaveRequest({
      shift: OWN_ROW,
      requesterId: 'member-requester',
      coverMode: 'OPEN_TEAM',
      substituteMemberId: undefined,
      now: REQUEST_NOW,
      ...overrides,
    });

  it('accepts a leave on an own upcoming shift', () => {
    expect(validate()).toEqual({ ok: true });
  });

  it('accepts a leave on a started shift nobody checked in to, with no cover asked', () => {
    expect(
      validate({
        now: new Date('2026-12-10T19:20:00+07:00'),
        coverMode: undefined,
      }),
    ).toEqual({ ok: true });
  });

  it.each([
    [
      'someone else shift',
      { requesterId: 'member-x' },
      'You can only send a request about your own shift.',
    ],
    [
      'a started shift the member checked in to',
      {
        shift: { ...OWN_ROW, checkInAt: '2026-12-10T12:01:00.000Z' },
        now: new Date('2026-12-10T19:20:00+07:00'),
      },
      'This shift has already started.',
    ],
    [
      'a shift that has ended',
      { now: new Date('2026-12-11T00:10:00+07:00') },
      'This shift has already started.',
    ],
    [
      'a started shift of someone else',
      { requesterId: 'member-x', now: new Date('2026-12-10T19:20:00+07:00') },
      'You can only send a request about your own shift.',
    ],
    [
      'a shift already on leave',
      { shift: { ...OWN_ROW, needsCover: true } },
      'This shift already has an open leave request.',
    ],
    [
      'an unknown cover mode',
      { coverMode: 'ANYONE' },
      'Choose who covers the shift.',
    ],
    [
      'an arranged leave without a substitute',
      { coverMode: 'ARRANGED' },
      'Choose who covers the shift.',
    ],
  ])('refuses %s', (_label, overrides, message) => {
    expect(validate(overrides)).toEqual({ ok: false, error: { message } });
  });
});

describe('validateSwapRequest', () => {
  const otherRow = buildSegmentRow({ id: 'other', memberId: 'member-x' });

  it('accepts an upcoming shift of another member', () => {
    expect(
      validateSwapRequest({
        shift: OWN_ROW,
        otherShift: otherRow,
        requesterId: 'member-requester',
        now: REQUEST_NOW,
      }),
    ).toEqual({ ok: true });
  });

  it.each([
    ['a missing shift', null],
    ['an own shift', { ...otherRow, memberId: 'member-requester' }],
    ['an open piece', { ...otherRow, memberId: null, status: 'OPEN' }],
  ])('refuses %s', (_label, otherShift) => {
    expect(
      validateSwapRequest({
        shift: OWN_ROW,
        otherShift,
        requesterId: 'member-requester',
        now: REQUEST_NOW,
      }),
    ).toEqual({
      ok: false,
      error: { message: 'Pick an upcoming shift held by another member.' },
    });
  });

  describe.each([
    ['needs cover', { needsCover: true }],
    ['was cancelled late', { isLateCancel: true }],
    ['was shortened', { previousEndTime: '24:00' }],
    ['had its start moved', { previousStartTime: '18:00' }],
  ])('refuses a shift that %s', (_label, flags) => {
    it.each([
      ['own', { shift: { ...OWN_ROW, ...flags }, otherShift: otherRow }],
      ['partner', { shift: OWN_ROW, otherShift: { ...otherRow, ...flags } }],
    ])('on the %s side', (_side, shifts) => {
      expect(
        validateSwapRequest({
          ...shifts,
          requesterId: 'member-requester',
          now: REQUEST_NOW,
        }),
      ).toEqual({
        ok: false,
        error: {
          message:
            'A shift that needs cover, was shortened or was cancelled late cannot be swapped.',
        },
      });
    });
  });
});

describe('validateAttendanceFixRequest', () => {
  const AFTER = new Date('2026-12-11T10:00:00+07:00');
  const checkedIn = {
    ...OWN_ROW,
    checkInAt: '2026-12-10T12:02:00.000Z',
    status: 'AUTO_CLOSED',
  };

  it('accepts a proposed check-out after the check-in', () => {
    expect(
      validateAttendanceFixRequest({
        shift: checkedIn,
        requesterId: 'member-requester',
        checkInAt: undefined,
        checkOutAt: '2026-12-10T17:00:00.000Z',
        now: AFTER,
      }),
    ).toEqual({ ok: true });
  });

  it.each([
    [
      'nothing proposed',
      undefined,
      undefined,
      AFTER,
      'Propose a check-in or a check-out time.',
    ],
    [
      'a shift not started',
      undefined,
      '2026-12-10T17:00:00.000Z',
      REQUEST_NOW,
      'This shift has not started yet.',
    ],
    [
      'a check-out before the check-in',
      undefined,
      '2026-12-10T12:00:00.000Z',
      AFTER,
      'The check-out must be after the check-in.',
    ],
  ])('refuses %s', (_label, checkInAt, checkOutAt, now, message) => {
    expect(
      validateAttendanceFixRequest({
        shift: checkedIn,
        requesterId: 'member-requester',
        checkInAt,
        checkOutAt,
        now,
      }),
    ).toEqual({ ok: false, error: { message } });
  });
});

describe('buildLeaveHoursWarning', () => {
  it('warns when the week falls under 29h without the shift', () => {
    const weekRows = [
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-11',
    ].map((date, index) =>
      buildSegmentRow({
        id: `row-${index}`,
        date,
        startTime: '14:00',
        endTime: '19:00',
      }),
    );
    const warning = buildLeaveHoursWarning({
      shift: OWN_ROW,
      weekRows: [...weekRows, OWN_ROW],
      minWeeklyHours: 29,
    });

    expect(warning).toEqual({
      message: 'Your week drops to {hours}h, under the {minimum}h minimum.',
      values: { hours: 20, minimum: 29 },
    });
    expect(renderMessage(viCatalog, warning!)).toBe(
      'Tuần của bạn còn 20h, dưới mức tối thiểu 29h.',
    );
  });

  it('says nothing when the week stays at the minimum', () => {
    expect(
      buildLeaveHoursWarning({
        shift: OWN_ROW,
        weekRows: [OWN_ROW],
        minWeeklyHours: 0,
      }),
    ).toBeNull();
  });
});

describe('readRequestsQuery', () => {
  it('reads the tabs and the type filter as clauses', () => {
    expect(readRequestsQuery({ status: 'OPEN', type: 'LEAVE' })).toEqual({
      ok: true,
      clauses: [
        { status: { in: ['PENDING', 'OPEN_FOR_COVER'] } },
        { requestType: { eq: 'LEAVE' } },
      ],
    });
    expect(readRequestsQuery({})).toEqual({ ok: true, clauses: [] });
  });

  it('refuses an unknown tab or type', () => {
    expect(readRequestsQuery({ status: 'LATER' }).ok).toBe(false);
    expect(readRequestsQuery({ type: 'BONUS' }).ok).toBe(false);
  });
});
