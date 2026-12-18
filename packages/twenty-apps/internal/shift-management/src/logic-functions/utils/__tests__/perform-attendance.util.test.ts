import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../../types/api-client';
import { type ShiftRow } from '../../../types/shift-row';
import {
  buildNightShift,
  buildShift,
  ictInstant,
  NIGHT_SHIFT_DATE,
} from '../../../utils/__tests__/attendance-fixtures';
import { performCheckIn } from '../perform-check-in.util';
import { performCheckOut } from '../perform-check-out.util';

const ACTOR = { workspaceMemberId: 'member-1' };

let store: ShiftRow[];
let settingRows: Record<string, unknown>[];
let mutations: Record<string, { __args: Record<string, unknown> }>[];

const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) => {
    if ('shifts' in request) {
      const { id } = (
        request.shifts as { __args: { filter: { id: { eq: string } } } }
      ).__args.filter;

      return {
        shifts: {
          edges: store
            .filter((row) => row.id === id.eq)
            .map((row) => ({ node: { ...row } })),
        },
      };
    }

    return {
      shiftSettings: { edges: settingRows.map((node) => ({ node })) },
    };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    mutations.push(request as (typeof mutations)[number]);

    const [name, { __args }] = Object.entries(request)[0] as [
      string,
      { __args: { id?: string; data: Record<string, unknown> } },
    ];

    if (name === 'updateShift') {
      const row = store.find((shift) => shift.id === __args.id);

      Object.assign(row ?? {}, __args.data);

      return { updateShift: row };
    }

    return { [name]: { id: 'log-1' } };
  }),
};

const at = (time: string, date?: string) => {
  vi.setSystemTime(ictInstant(time, date));
};

const writesNamed = (name: string) =>
  mutations
    .filter((mutation) => name in mutation)
    .map((mutation) => mutation[name].__args);

const checkIn = (source: 'CRM' | 'MATTERMOST' = 'CRM', shiftId = 'shift-1') =>
  performCheckIn(fakeClient, { shiftId, actor: ACTOR, source });

const checkOut = (
  overrides: {
    crispNotesConfirmed?: boolean;
    handoverNote?: string | null;
    skipCrispNoteGate?: boolean;
  } = {},
) =>
  performCheckOut(fakeClient, {
    shiftId: 'shift-1',
    actor: ACTOR,
    source: 'CRM',
    crispNotesConfirmed: true,
    handoverNote: null,
    ...overrides,
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  store = [buildShift()];
  settingRows = [];
  mutations = [];
  vi.mocked(fakeClient.query).mockClear();
  vi.mocked(fakeClient.mutation).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('performCheckIn', () => {
  it('checks in, marks the source and logs it (AC-12)', async () => {
    at('14:11');

    const result = await checkIn();

    expect(result).toMatchObject({
      success: true,
      shift: {
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('14:11').toISOString(),
        checkInLateMinutes: 11,
        attendanceSource: 'CRM',
      },
    });
    expect(writesNamed('createShiftActivityLog')).toEqual([
      {
        data: expect.objectContaining({
          actorMemberId: 'member-1',
          action: 'CHECK_IN',
          entity: 'shift',
          entityId: 'shift-1',
          oldValue: { status: 'UPCOMING', checkInAt: null },
          newValue: expect.objectContaining({
            checkInLateMinutes: 11,
            source: 'CRM',
          }),
        }),
      },
    ]);
  });

  it('records a Mattermost punch as Mattermost (AC-4)', async () => {
    at('14:00');

    const result = await checkIn('MATTERMOST');

    expect(result).toMatchObject({
      success: true,
      shift: { attendanceSource: 'MATTERMOST' },
    });
    expect(writesNamed('createShiftActivityLog')[0]).toMatchObject({
      data: { newValue: { source: 'MATTERMOST' } },
    });
  });

  it('keeps the first check-in when a second one follows (edge 10)', async () => {
    at('14:00');
    await checkIn('CRM');
    at('14:02');

    const second = await checkIn('MATTERMOST');

    expect(second).toEqual({
      success: false,
      error: 'Already checked in.',
      values: undefined,
    });
    expect(store[0]).toMatchObject({
      checkInAt: ictInstant('14:00').toISOString(),
      attendanceSource: 'CRM',
    });
    expect(writesNamed('updateShift')).toHaveLength(1);
    expect(writesNamed('createShiftActivityLog')).toHaveLength(1);
  });

  it('allows the 00:00 shift of the next day from 23:45 (edge 11)', async () => {
    store = [buildNightShift()];
    at('23:45', '2026-12-08');

    const result = await checkIn();

    expect(result).toMatchObject({
      success: true,
      shift: { status: 'IN_PROGRESS', checkInLateMinutes: null },
    });
  });

  it('answers a rejection with its message and values, writing nothing', async () => {
    at('13:30');

    expect(await checkIn()).toEqual({
      success: false,
      error: 'Too early to check in — opens {opensAt} ICT.',
      values: { opensAt: '13:45' },
    });
    expect(mutations).toEqual([]);
  });

  it('opens the window by the saved setting', async () => {
    settingRows = [{ checkInOpensBeforeMinutes: 30 }];
    at('13:30');

    expect(await checkIn()).toMatchObject({ success: true });
  });

  it('refuses a legacy row without instants, writing nothing', async () => {
    store = [buildShift({ startsAt: null, endsAt: null })];
    at('14:00');

    expect(await checkIn()).toMatchObject({
      success: false,
      error:
        'This shift has no scheduled start and end time, so attendance cannot be recorded.',
    });
    expect(mutations).toEqual([]);
  });

  it('reports an unknown shift', async () => {
    at('14:00');

    expect(await checkIn('CRM', 'missing')).toEqual({
      success: false,
      error: 'Shift not found.',
    });
    expect(mutations).toEqual([]);
  });
});

describe('performCheckOut', () => {
  const checkedInStore = () => [
    buildShift({
      status: 'IN_PROGRESS',
      checkInAt: ictInstant('14:11').toISOString(),
      checkInLateMinutes: 11,
      attendanceSource: 'CRM',
    }),
  ];

  beforeEach(() => {
    store = checkedInStore();
  });

  it('pays the whole shift after a late check-in and logs it (AC-12)', async () => {
    at('19:00');

    const result = await checkOut({ handoverNote: 'Two tickets left' });

    expect(result).toMatchObject({
      success: true,
      shift: {
        status: 'COMPLETED',
        workingMinutes: 300,
        checkOutAt: ictInstant('19:00').toISOString(),
        crispNotesConfirmed: true,
        handoverNote: 'Two tickets left',
        attendanceSource: 'CRM',
      },
    });
    expect(writesNamed('createShiftActivityLog')).toEqual([
      {
        data: expect.objectContaining({
          actorMemberId: 'member-1',
          action: 'CHECK_OUT',
          entityId: 'shift-1',
          newValue: expect.objectContaining({
            workingMinutes: 300,
            source: 'CRM',
          }),
        }),
      },
    ]);
  });

  it('pays up to the check-out when it is 20 minutes early (edge 12)', async () => {
    at('18:40');

    expect(await checkOut()).toMatchObject({
      success: true,
      shift: { workingMinutes: 280 },
    });
  });

  it('refuses without the Crisp confirmation and writes nothing (AC-13)', async () => {
    at('19:00');

    expect(await checkOut({ crispNotesConfirmed: false })).toMatchObject({
      success: false,
      error:
        'Confirm that you have noted your open Chatwoot conversations before checking out.',
    });
    expect(mutations).toEqual([]);
  });

  it('skips the Crisp gate on request and leaves the row unconfirmed', async () => {
    at('19:00');

    const result = await checkOut({
      crispNotesConfirmed: false,
      skipCrispNoteGate: true,
    });

    expect(result).toMatchObject({
      success: true,
      shift: { status: 'COMPLETED', crispNotesConfirmed: false },
    });
  });

  it('does not require the confirmation once the setting is off', async () => {
    settingRows = [{ requireCrispNoteOnCheckOut: false }];
    at('19:00');

    expect(await checkOut({ crispNotesConfirmed: false })).toMatchObject({
      success: true,
    });
  });

  it('pays the 5h of a night shift started the evening before', async () => {
    store = [
      buildNightShift({
        status: 'IN_PROGRESS',
        checkInAt: ictInstant('23:50', '2026-12-08').toISOString(),
      }),
    ];
    at('05:00', NIGHT_SHIFT_DATE);

    expect(await checkOut()).toMatchObject({
      success: true,
      shift: { workingMinutes: 300 },
    });
  });

  it('refuses a second check-out', async () => {
    at('19:00');
    await checkOut();
    at('19:01');

    expect(await checkOut()).toMatchObject({
      success: false,
      error: 'Already checked out.',
    });
    expect(writesNamed('updateShift')).toHaveLength(1);
  });

  it('reports an unknown shift', async () => {
    store = [];
    at('19:00');

    expect(await checkOut()).toEqual({
      success: false,
      error: 'Shift not found.',
    });
  });
});
