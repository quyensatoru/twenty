import { describe, expect, it } from 'vitest';

import { type ShiftRequestRow } from '../../types/shift-request-row';
import { type ShiftRow } from '../../types/shift-row';
import { buildRequestImpact } from '../build-request-impact.util';
import { mergeShiftSettings } from '../merge-shift-settings.util';
import { planRequestApproval } from '../plan-request-approval.util';
import {
  buildRequest,
  buildSegmentRow,
  REQUEST_NOW,
  THURSDAY,
} from './request-fixtures';

const SETTINGS = mergeShiftSettings(null);
const NAMES = new Map<string, string | null>([
  ['member-claimant', 'Hương ND'],
  ['member-requester', 'Vy VTK'],
]);

const LEAVE = buildRequest({ id: 'leave-1' });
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

// Thursday: the requester gives up the evening, the claimant works the
// afternoon just before it (the design's "làm rồi nghỉ, vào ca sau").
const ROWS: ShiftRow[] = [
  buildSegmentRow({ needsCover: true, requestId: 'leave-1' }),
  buildSegmentRow({
    id: 'claimant-afternoon',
    memberId: 'member-claimant',
    startTime: '14:00',
    endTime: '19:00',
  }),
  buildSegmentRow({
    id: 'requester-monday',
    date: '2026-12-07',
    status: 'COMPLETED',
  }),
  buildSegmentRow({
    id: 'someone-else',
    memberId: 'member-other',
    startTime: '09:00',
    endTime: '14:00',
  }),
];

const impactOf = (request: ShiftRequestRow, rows: ShiftRow[] = ROWS) =>
  buildRequestImpact({
    request,
    decision: planRequestApproval({
      request,
      parentLeave: request.parentRequestId === null ? null : LEAVE,
      rows,
      attendance: null,
      memberNames: NAMES,
      settings: SETTINGS,
      actorMemberId: 'manager-1',
      reviewNote: null,
      now: REQUEST_NOW,
    }),
    rows,
    memberNameById: NAMES,
    minWeeklyHours: SETTINGS.minWeeklyHours,
  });

const describeItems = (items: ReturnType<typeof impactOf>['after']) =>
  items.map((item) => [
    item.startTime,
    item.endTime,
    item.memberName,
    item.isChanged,
  ]);

describe('buildRequestImpact', () => {
  it('shows the takeover split of AC-16 before and after, next to the claimant’s own shift', () => {
    const impact = impactOf(CLAIM);

    expect(impact.error).toBeNull();
    expect(describeItems(impact.before)).toEqual([
      ['14:00', '19:00', 'Hương ND', false],
      ['19:00', '24:00', 'Vy VTK', false],
    ]);
    expect(describeItems(impact.after)).toEqual([
      ['14:00', '19:00', 'Hương ND', false],
      ['19:00', '22:00', 'Hương ND', true],
      ['22:00', '24:00', null, true],
    ]);
    expect(impact.after.every((item) => item.date === THURSDAY)).toBe(true);
  });

  it('gives the week hours of everyone whose hours move', () => {
    expect(impactOf(CLAIM).hours).toEqual([
      {
        memberId: 'member-claimant',
        memberName: 'Hương ND',
        beforeMinutes: 300,
        afterMinutes: 480,
      },
      {
        memberId: 'member-requester',
        memberName: 'Vy VTK',
        beforeMinutes: 600,
        afterMinutes: 300,
      },
    ]);
    expect(impactOf(CLAIM).minWeeklyMinutes).toBe(1740);
  });

  it('opens the whole shift to the team when a leave nobody took is approved', () => {
    const impact = impactOf(LEAVE);

    expect(describeItems(impact.after)).toEqual([
      ['19:00', '24:00', null, true],
    ]);
  });

  it('answers why the approval would fail, with nothing to show', () => {
    const impact = impactOf(CLAIM, ROWS.slice(1));

    expect(impact).toMatchObject({
      before: [],
      after: [],
      hours: [],
      error: { message: 'This window is no longer open.' },
    });
  });
});
