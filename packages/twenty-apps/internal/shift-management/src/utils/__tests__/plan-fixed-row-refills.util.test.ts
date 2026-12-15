import { describe, expect, it } from 'vitest';

import {
  type RefillCandidateShift,
  planFixedRowRefills,
} from '../plan-fixed-row-refills.util';

const NOW = new Date('2026-12-14T03:00:00Z');

const TEMPLATE = {
  id: 'template-morning',
  startTime: '09:00',
  endTime: '14:00',
  dayKind: 'WEEKDAY',
  isActive: true,
  fixedMemberIds: ['member-new'],
};

const buildRow = (
  overrides: Partial<RefillCandidateShift> = {},
): RefillCandidateShift => ({
  id: 'shift-1',
  shiftTemplateId: 'template-morning',
  date: '2026-12-15',
  memberId: null,
  source: 'FIXED',
  status: 'UNFILLED',
  requestId: null,
  originShiftId: null,
  startTime: '09:00',
  endTime: '14:00',
  startsAt: '2026-12-15T02:00:00.000Z',
  generationKey: 'template-morning|2026-12-15|member-old',
  ...overrides,
});

const plan = (existing: RefillCandidateShift[], templates = [TEMPLATE]) =>
  planFixedRowRefills({ templates, existing, now: NOW });

describe('planFixedRowRefills', () => {
  it('hands a row orphaned by a replaced fixed member to the new one', () => {
    expect(plan([buildRow()])).toEqual([
      {
        shiftId: 'shift-1',
        memberId: 'member-new',
        previousMemberId: 'member-old',
      },
    ]);
  });

  it.each([
    ['carries a request', { requestId: 'leave-1' }],
    ['is a split piece', { originShiftId: 'shift-0' }],
    ['covers only part of the slot', { endTime: '11:00' }],
    ['has already started', { startsAt: '2026-12-14T02:00:00.000Z' }],
    ['is not FIXED', { source: 'MANAGER' }],
    ['still has a holder', { memberId: 'member-x', status: 'UPCOMING' }],
  ])('leaves a row that %s alone', (_label, overrides) => {
    expect(plan([buildRow(overrides)])).toEqual([]);
  });

  it('leaves a row whose original holder is still a fixed member', () => {
    expect(
      plan(
        [buildRow()],
        [{ ...TEMPLATE, fixedMemberIds: ['member-old', 'member-new'] }],
      ),
    ).toEqual([]);
  });

  it('skips a fixed member who already holds a row on that slot and day', () => {
    expect(
      plan([
        buildRow(),
        buildRow({
          id: 'shift-2',
          memberId: 'member-new',
          status: 'UPCOMING',
          generationKey: 'template-morning|2026-12-15|member-new',
        }),
      ]),
    ).toEqual([]);
  });

  it('gives one fixed member at most one of two orphaned rows on a day', () => {
    expect(
      plan([
        buildRow(),
        buildRow({
          id: 'shift-2',
          generationKey: 'template-morning|2026-12-15|member-older',
        }),
      ]),
    ).toHaveLength(1);
  });
});
