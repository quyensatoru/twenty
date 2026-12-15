import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type ShiftMemberRow } from '../../../types/shift-member-row';
import { type ShiftRow } from '../../../types/shift-row';
import { type ShiftTemplateRow } from '../../../types/shift-template-row';
import { type SpecialDayRow } from '../../../types/special-day-row';
import { planTakeoverSplit } from '../../../utils/plan-takeover-split.util';
import { ensureWeekShifts } from '../ensure-week-shifts.util';

type StoredShift = Partial<ShiftRow> & {
  generationKey?: string;
  deletedAt?: string;
};

const isSoftDeleted = (shift: StoredShift) => shift.deletedAt !== undefined;

type FakeState = {
  templates: ShiftTemplateRow[];
  holidays: SpecialDayRow[];
  members: ShiftMemberRow[];
  shifts: StoredShift[];
};

type DateFilter = { date: { gte?: string; lte?: string } };

const buildTemplate = (
  overrides: Partial<ShiftTemplateRow> = {},
): ShiftTemplateRow => ({
  id: 'template-evening',
  name: 'Tối',
  code: 'TC-TT-T',
  startTime: '19:00',
  endTime: '24:00',
  dayKind: 'WEEKDAY',
  earlyCheckInMinutes: null,
  lateCheckOutMinutes: null,
  salaryPerHour: null,
  color: null,
  isActive: true,
  headcount: 2,
  isRequired: true,
  fixedMemberIds: ['member-a', 'member-b'],
  allowedMemberIds: [],
  minHours: null,
  maxHours: null,
  ...overrides,
});

const buildMember = (memberId: string, isActive = true): ShiftMemberRow => ({
  id: `row-${memberId}`,
  memberId,
  memberRole: 'CS',
  crispName: null,
  mattermostUserId: null,
  isActive,
  leftAt: null,
});

const buildHoliday = (date: string, multiplier: number): SpecialDayRow => ({
  id: `holiday-${date}`,
  name: 'Holiday',
  kind: 'SPECIFIC',
  month: null,
  day: null,
  date,
  multiplier,
  isActive: true,
});

const readDateRange = (request: Record<string, unknown>) => {
  const { __args } = request.shifts as {
    __args: { filter: { and: Record<string, unknown>[] } };
  };
  const clauses = __args.filter.and as Partial<DateFilter>[];
  const gte = clauses.find((clause) => clause.date?.gte)?.date?.gte;
  const lte = clauses.find((clause) => clause.date?.lte)?.date?.lte;

  return { gte, lte };
};

const buildFakeClient = (state: FakeState): ApiClient => ({
  query: vi.fn(async (request: Record<string, unknown>) => {
    if ('shiftTemplates' in request) {
      return {
        shiftTemplates: {
          edges: state.templates
            .filter((template) => template.isActive)
            .map((node) => ({ node })),
        },
      };
    }

    if ('specialDays' in request) {
      return {
        specialDays: { edges: state.holidays.map((node) => ({ node })) },
      };
    }

    if ('shiftMembers' in request) {
      return {
        shiftMembers: { edges: state.members.map((node) => ({ node })) },
      };
    }

    const { filter } = (
      request.shifts as { __args: { filter: Record<string, unknown> } }
    ).__args;
    const clauses = (filter.and as Record<string, unknown>[] | undefined) ?? [
      filter,
    ];
    const keyClause = clauses.find((clause) => 'generationKey' in clause) as
      { generationKey: { eq: string } | { in: string[] } } | undefined;
    // Like the API, soft-deleted rows only show when the filter names deletedAt.
    const wantsDeleted = clauses.some((clause) => 'deletedAt' in clause);

    if (keyClause !== undefined) {
      const wantedKeys =
        'eq' in keyClause.generationKey
          ? [keyClause.generationKey.eq]
          : keyClause.generationKey.in;

      return {
        shifts: {
          edges: state.shifts
            .filter(
              (shift) =>
                shift.generationKey !== undefined &&
                wantedKeys.includes(shift.generationKey) &&
                isSoftDeleted(shift) === wantsDeleted,
            )
            .map((node) => ({ node })),
        },
      };
    }

    const { gte = '', lte = '9999-12-31' } = readDateRange(request);

    return {
      shifts: {
        edges: state.shifts
          .filter(
            (shift) =>
              !isSoftDeleted(shift) &&
              (shift.date ?? '') >= gte &&
              (shift.date ?? '') <= lte,
          )
          .map((node) => ({ node })),
      },
    };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    if ('createShiftActivityLog' in request) {
      return { createShiftActivityLog: { id: 'log' } };
    }

    if ('updateShift' in request) {
      const { id, data } = (
        request.updateShift as {
          __args: { id: string; data: Partial<StoredShift> };
        }
      ).__args;
      const updated = state.shifts.find((shift) => shift.id === id)!;

      Object.assign(updated, data);

      return { updateShift: updated };
    }

    const { data } = (request.createShift as { __args: { data: StoredShift } })
      .__args;

    if (
      data.generationKey !== undefined &&
      state.shifts.some((shift) => shift.generationKey === data.generationKey)
    ) {
      throw new Error('duplicate key value violates unique constraint');
    }

    const created = { id: `shift-${state.shifts.length + 1}`, ...data };

    state.shifts.push(created);

    return { createShift: created };
  }),
});

const WEEK_START = '2026-12-07';
const SUNDAY_BEFORE = new Date('2026-12-06T03:00:00Z');

let state: FakeState;
let client: ApiClient;

beforeEach(() => {
  state = {
    templates: [buildTemplate()],
    holidays: [],
    members: [buildMember('member-a'), buildMember('member-b')],
    shifts: [],
  };
  client = buildFakeClient(state);
});

describe('ensureWeekShifts', () => {
  it('creates a fixed row per member and day, Tối T2-T6 with 2 members being 10', async () => {
    const created = await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    expect(created).toHaveLength(10);
    expect(state.shifts).toHaveLength(10);
    expect(state.shifts[0]).toMatchObject({
      date: '2026-12-07',
      memberId: 'member-a',
      shiftTemplateId: 'template-evening',
      source: 'FIXED',
      status: 'UPCOMING',
      startsAt: '2026-12-07T12:00:00.000Z',
      endsAt: '2026-12-07T17:00:00.000Z',
    });
  });

  it('keys each fixed row by template, day and member', async () => {
    await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    expect(state.shifts[0].generationKey).toBe(
      'template-evening|2026-12-07|member-a',
    );
  });

  it('creates each row once when two calls race, the refused insert read as done', async () => {
    const [first, second] = await Promise.all([
      ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE),
      ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE),
    ]);

    expect(state.shifts).toHaveLength(10);
    expect(first.length + second.length).toBe(10);
  });

  it('still fails on an insert error that is not a duplicate', async () => {
    vi.mocked(client.mutation).mockRejectedValueOnce(new Error('timeout'));

    await expect(
      ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE),
    ).rejects.toThrow('timeout');
  });

  it('skips a row whose key a soft-deleted row still holds', async () => {
    state.shifts = [
      {
        id: 'deleted-row',
        date: '2026-12-07',
        memberId: 'member-a',
        generationKey: 'template-evening|2026-12-07|member-a',
        deletedAt: '2026-12-05T10:00:00.000Z',
      },
    ];

    const created = await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    expect(created).toHaveLength(9);
    expect(state.shifts.filter((shift) => !isSoftDeleted(shift))).toHaveLength(
      9,
    );
  });

  it('attempts no insert for rows a manager deleted, run after run', async () => {
    await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    for (const shift of state.shifts.slice(0, 3)) {
      shift.deletedAt = '2026-12-05T10:00:00.000Z';
    }

    vi.mocked(client.mutation).mockClear();

    expect(await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE)).toEqual(
      [],
    );
    expect(await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE)).toEqual(
      [],
    );
    expect(client.mutation).not.toHaveBeenCalled();
  });

  it('inserts only the rows no row holds, live or deleted, and does not retry the held ones', async () => {
    state.shifts = [
      {
        id: 'deleted-row',
        generationKey: 'template-evening|2026-12-07|member-a',
        deletedAt: '2026-12-05T10:00:00.000Z',
      },
      {
        id: 'live-row-of-another-status',
        generationKey: 'template-evening|2026-12-07|member-b',
        date: '2026-12-07',
        memberId: null,
        status: 'UNFILLED',
      },
    ];

    const created = await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    expect(created).toHaveLength(8);
    expect(client.mutation).toHaveBeenCalledTimes(8);
  });

  it('looks the planned keys up in reads of at most 50, live and deleted', async () => {
    state.templates = Array.from({ length: 6 }, (_unused, index) =>
      buildTemplate({ id: `template-${index}`, code: `TC-${index}` }),
    );

    await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    const keyLookups = vi
      .mocked(client.query)
      .mock.calls.map(([request]) => request)
      .filter((request) => 'shifts' in request)
      .flatMap((request) => {
        const { filter } = (
          request.shifts as { __args: { filter: Record<string, unknown> } }
        ).__args;
        const clauses = (filter.and as Record<string, unknown>[]) ?? [filter];
        const keyClause = clauses.find(
          (clause) => 'generationKey' in clause,
        ) as { generationKey: { in: string[] } } | undefined;

        return keyClause === undefined ? [] : [keyClause.generationKey.in];
      });

    expect(state.shifts).toHaveLength(60);
    expect(keyLookups.map((keys) => keys.length)).toEqual([50, 50, 10, 10]);
  });

  it('creates nothing on a second sequential run', async () => {
    await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);
    const secondRun = await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    expect(secondRun).toEqual([]);
    expect(state.shifts).toHaveLength(10);
  });

  it('finishes the week on the next call after a create failed midway', async () => {
    const mutation = vi.mocked(client.mutation);
    const original = mutation.getMockImplementation()!;
    let createCount = 0;

    mutation.mockImplementation(async (request) => {
      if (++createCount === 4) {
        throw new Error('create failed');
      }

      return original(request);
    });

    await expect(
      ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE),
    ).rejects.toThrow('create failed');
    expect(state.shifts).toHaveLength(3);

    mutation.mockImplementation(original);

    expect(
      await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE),
    ).toHaveLength(7);
    expect(state.shifts).toHaveLength(10);
  });

  it('stamps the 2x multiplier of the 24/11/2026 holiday on that day', async () => {
    state.holidays = [buildHoliday('2026-11-24', 2)];

    await ensureWeekShifts(
      client,
      '2026-11-23',
      new Date('2026-11-22T03:00:00Z'),
    );

    expect(
      state.shifts
        .filter((shift) => shift.rateMultiplier === 2)
        .map((shift) => shift.date),
    ).toEqual(['2026-11-24', '2026-11-24']);
    expect(
      state.shifts.filter((shift) => shift.rateMultiplier === null),
    ).toHaveLength(8);
  });

  it('does not recreate a row that was cancelled', async () => {
    state.shifts.push({
      id: 'shift-cancelled',
      date: '2026-12-08',
      shiftTemplateId: 'template-evening',
      memberId: 'member-a',
      status: 'CANCELLED',
    });

    await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    expect(
      state.shifts.filter(
        (shift) => shift.date === '2026-12-08' && shift.memberId === 'member-a',
      ),
    ).toHaveLength(1);
    expect(state.shifts).toHaveLength(10);
  });

  it('never invents a row for a slot that has already started', async () => {
    const wednesdayEvening = new Date('2026-12-09T12:30:00Z');

    await ensureWeekShifts(client, WEEK_START, wednesdayEvening);

    expect(state.shifts.map((shift) => shift.date).sort()).toEqual([
      '2026-12-10',
      '2026-12-10',
      '2026-12-11',
      '2026-12-11',
    ]);
  });

  it('skips a fixed member who left or has no member row', async () => {
    state.templates = [
      buildTemplate({ fixedMemberIds: ['member-a', 'member-b', 'member-c'] }),
    ];
    state.members = [buildMember('member-a'), buildMember('member-b', false)];

    await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    expect(state.shifts).toHaveLength(5);
    expect(new Set(state.shifts.map((shift) => shift.memberId))).toEqual(
      new Set(['member-a']),
    );
  });

  describe('after the week was generated', () => {
    const rowsOn = (date: string) =>
      state.shifts.filter((shift) => shift.date === date);

    beforeEach(async () => {
      await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);
    });

    it('does not plan a row back when an uncovered leave freed it', async () => {
      const [leaveRow] = rowsOn('2026-12-09');

      Object.assign(leaveRow, { status: 'UNFILLED', memberId: null });

      expect(await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE)).toEqual(
        [],
      );
      expect(rowsOn('2026-12-09')).toHaveLength(2);
    });

    it('does not plan a row back when a swap moved the rows to other members', async () => {
      const [firstRow, secondRow] = rowsOn('2026-12-09');

      firstRow.memberId = 'member-x';
      secondRow.memberId = 'member-y';

      expect(await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE)).toEqual(
        [],
      );
    });

    it('does not fill the slot a departed fixed member left behind', async () => {
      state.members = [buildMember('member-a'), buildMember('member-b', false)];

      for (const row of state.shifts.filter(
        (shift) => shift.memberId === 'member-b',
      )) {
        Object.assign(row, { status: 'UNFILLED', memberId: null });
      }

      expect(await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE)).toEqual(
        [],
      );
    });

    it('plans nothing back after a FIXED row is split twice, and still tops up a new fixed member', async () => {
      const [fixedRow] = rowsOn('2026-12-09') as ShiftRow[];
      const applySplit = (
        original: ShiftRow,
        window: { startTime: string; endTime: string },
        substituteId: string,
      ) => {
        const split = planTakeoverSplit({
          original,
          window,
          substituteId,
          requestId: `claim-${substituteId}`,
          openRequestId: 'leave-1',
          takeoverMinHours: 2,
          now: SUNDAY_BEFORE,
        });

        Object.assign(original, split.cancel.data);
        split.create.forEach((draft, index) =>
          state.shifts.push({ ...draft, id: `${original.id}-piece-${index}` }),
        );

        return state.shifts.find(
          (shift) => shift.memberId === null && shift.status === 'OPEN',
        ) as ShiftRow;
      };

      const openPiece = applySplit(
        fixedRow,
        { startTime: '19:00', endTime: '21:00' },
        'member-ctv',
      );

      applySplit(
        openPiece,
        { startTime: '21:00', endTime: '23:00' },
        'member-ctv-2',
      );

      expect(
        rowsOn('2026-12-09').filter((shift) => shift.source === 'FIXED'),
      ).toHaveLength(2);
      expect(await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE)).toEqual(
        [],
      );

      state.templates = [
        buildTemplate({ fixedMemberIds: ['member-a', 'member-b', 'member-c'] }),
      ];
      state.members.push(buildMember('member-c'));

      const toppedUp = await ensureWeekShifts(
        client,
        WEEK_START,
        SUNDAY_BEFORE,
      );

      expect(toppedUp.map((shift) => shift.date)).toContain('2026-12-09');
      expect(toppedUp).toHaveLength(5);
    });

    describe('when the fixed member of a slot is replaced', () => {
      const replaceMemberB = ({ leaveFirst }: { leaveFirst: boolean }) => {
        const freeRowsOfMemberB = () => {
          for (const row of state.shifts.filter(
            (shift) => shift.memberId === 'member-b',
          )) {
            Object.assign(row, {
              status: 'UNFILLED',
              memberId: null,
              requestId: null,
              originShiftId: null,
            });
          }
        };

        if (leaveFirst) {
          state.members = [
            buildMember('member-a'),
            buildMember('member-b', false),
          ];
          freeRowsOfMemberB();
        }

        state.templates = [
          buildTemplate({ fixedMemberIds: ['member-a', 'member-c'] }),
        ];
        state.members = [
          buildMember('member-a'),
          buildMember('member-b', false),
          buildMember('member-c'),
        ];

        if (!leaveFirst) {
          freeRowsOfMemberB();
        }
      };

      it.each([
        ['the old member left before the template changed', true],
        ['the template changed before the old member left', false],
      ])(
        'hands the freed rows to the new fixed member when %s',
        async (_label, leaveFirst) => {
          replaceMemberB({ leaveFirst });

          expect(
            await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE),
          ).toEqual([]);
          expect(
            state.shifts.filter((shift) => shift.memberId === 'member-c'),
          ).toHaveLength(5);
          expect(
            state.shifts.every(
              (shift) => shift.status === 'UPCOMING' && shift.memberId !== null,
            ),
          ).toBe(true);
          expect(state.shifts).toHaveLength(10);
        },
      );

      it('leaves a row that has already started open', async () => {
        replaceMemberB({ leaveFirst: false });

        await ensureWeekShifts(
          client,
          WEEK_START,
          new Date('2026-12-09T12:30:00Z'),
        );

        expect(
          state.shifts
            .filter((shift) => shift.memberId === 'member-c')
            .map((shift) => shift.date),
        ).toEqual(['2026-12-10', '2026-12-11']);
      });

      it('leaves an approved leave of a member who is still fixed open', async () => {
        const [leaveRow] = rowsOn('2026-12-09').filter(
          (shift) => shift.memberId === 'member-a',
        );

        Object.assign(leaveRow, {
          status: 'UNFILLED',
          memberId: null,
          requestId: null,
          originShiftId: null,
        });
        state.templates = [
          buildTemplate({
            fixedMemberIds: ['member-a', 'member-b', 'member-c'],
          }),
        ];
        state.members.push(buildMember('member-c'));

        await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

        expect(leaveRow).toMatchObject({ status: 'UNFILLED', memberId: null });
      });
    });

    it('creates the rows of a fixed member added later', async () => {
      state.templates = [
        buildTemplate({ fixedMemberIds: ['member-a', 'member-b', 'member-c'] }),
      ];
      state.members.push(buildMember('member-c'));

      const created = await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

      expect(created).toHaveLength(5);
      expect(new Set(created.map((shift) => shift.memberId))).toEqual(
        new Set(['member-c']),
      );
      expect(await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE)).toEqual(
        [],
      );
    });
  });

  it('reads only the Monday to Friday rows of the week', async () => {
    await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE);

    const shiftQuery = vi
      .mocked(client.query)
      .mock.calls.map(([request]) => request)
      .find((request) => 'shifts' in request)!;

    expect(readDateRange(shiftQuery)).toEqual({
      gte: '2026-12-07',
      lte: '2026-12-11',
    });
  });

  it('writes nothing when no template has a fixed member', async () => {
    state.templates = [buildTemplate({ fixedMemberIds: [] })];

    expect(await ensureWeekShifts(client, WEEK_START, SUNDAY_BEFORE)).toEqual(
      [],
    );
    expect(client.mutation).not.toHaveBeenCalled();
  });

  it('rejects a week start that is not a Monday before writing anything', async () => {
    await expect(
      ensureWeekShifts(client, '2026-12-08', SUNDAY_BEFORE),
    ).rejects.toThrow(/Monday/);
    expect(client.mutation).not.toHaveBeenCalled();
  });
});
