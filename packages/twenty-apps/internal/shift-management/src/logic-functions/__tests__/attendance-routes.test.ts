import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type ShiftRow } from '../../types/shift-row';
import {
  buildShift,
  ictInstant,
} from '../../utils/__tests__/attendance-fixtures';
import checkIn from '../check-in';
import checkOut from '../check-out';
import { forbidden } from '../utils/http-response.util';
import { readShiftAccess } from '../utils/read-shift-access.util';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

let store: ShiftRow[];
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

    return { shiftSettings: { edges: [] } };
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

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));
vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));

const CS_ACCESS = { workspaceMemberId: 'member-1', role: 'CS', member: null };
const OTHER_CS_ACCESS = {
  workspaceMemberId: 'member-2',
  role: 'CS',
  member: null,
};
const MANAGER_ACCESS = {
  workspaceMemberId: 'manager-1',
  role: 'MANAGER',
  member: null,
};

const givenAccess = (access: typeof CS_ACCESS) => {
  vi.mocked(readShiftAccess).mockResolvedValue(access as never);
};

const callCheckIn = async (body: Record<string, unknown>) =>
  (await checkIn.config.handler(
    { body } as never,
    { workspaceMemberId: 'member-1' } as never,
  )) as Record<string, unknown>;

const callCheckOut = async (body: Record<string, unknown>) =>
  (await checkOut.config.handler(
    { body } as never,
    { workspaceMemberId: 'member-1' } as never,
  )) as Record<string, unknown>;

const writesNamed = (name: string) =>
  mutations
    .filter((mutation) => name in mutation)
    .map((mutation) => mutation[name].__args);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(ictInstant('14:11'));
  store = [buildShift()];
  mutations = [];
  givenAccess(CS_ACCESS);
  vi.mocked(fakeClient.query).mockClear();
  vi.mocked(fakeClient.mutation).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  ['check-in', callCheckIn],
  ['check-out', callCheckOut],
] as const)('%s route guards', (_name, call) => {
  it('answers a role denial as is, touching no data', async () => {
    const denial = forbidden('You do not have access to CS Shift.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    expect(await call({ shiftId: 'shift-1' })).toBe(denial);
    expect(readShiftAccess).toHaveBeenCalledWith(
      { workspaceMemberId: 'member-1' },
      'READ',
    );
    expect(fakeClient.query).not.toHaveBeenCalled();
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it.each([undefined, '', 42])(
    'requires a usable shiftId (%s)',
    async (shiftId) => {
      expect(await call({ shiftId })).toEqual({
        success: false,
        error: 'shiftId is required.',
      });
      expect(fakeClient.mutation).not.toHaveBeenCalled();
    },
  );

  it('reports an unknown shift', async () => {
    expect(await call({ shiftId: 'missing' })).toEqual({
      success: false,
      error: 'Shift not found.',
    });
  });

  it("answers 403 to a CS on another member's shift, writing nothing", async () => {
    givenAccess(OTHER_CS_ACCESS);

    expect(await call({ shiftId: 'shift-1' })).toEqual(
      forbidden('You do not have permission to do this.'),
    );
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it.each(['MANAGER', 'ADMIN'] as const)(
    "answers 403 to a %s on another member's shift, writing nothing (spec 2.2)",
    async (role) => {
      givenAccess({ ...MANAGER_ACCESS, role });

      expect(await call({ shiftId: 'shift-1' })).toEqual(
        forbidden('You do not have permission to do this.'),
      );
      expect(fakeClient.mutation).not.toHaveBeenCalled();
      expect(store[0].checkInAt).toBeNull();
    },
  );

  it('answers 403 on an unassigned shift', async () => {
    store = [buildShift({ memberId: null })];

    expect(await call({ shiftId: 'shift-1' })).toEqual(
      forbidden('You do not have permission to do this.'),
    );
  });

  it('answers a failure of the data layer as a business error', async () => {
    vi.mocked(fakeClient.query).mockRejectedValueOnce(new Error('db down'));

    expect(await call({ shiftId: 'shift-1' })).toEqual({
      success: false,
      error: 'db down',
    });
  });
});

describe('check-in route', () => {
  it('checks the member in and returns the updated row', async () => {
    const result = await callCheckIn({ shiftId: 'shift-1' });

    expect(result).toMatchObject({
      success: true,
      shift: {
        id: 'shift-1',
        status: 'IN_PROGRESS',
        checkInLateMinutes: 11,
        attendanceSource: 'CRM',
      },
    });
    expect(writesNamed('createShiftActivityLog')).toMatchObject([
      { data: { action: 'CHECK_IN', actorMemberId: 'member-1' } },
    ]);
  });

  it('lets a manager punch their own shift, logging the manager', async () => {
    store = [buildShift({ memberId: 'manager-1' })];
    givenAccess(MANAGER_ACCESS);

    expect(await callCheckIn({ shiftId: 'shift-1' })).toMatchObject({
      success: true,
    });
    expect(writesNamed('createShiftActivityLog')).toMatchObject([
      { data: { actorMemberId: 'manager-1' } },
    ]);
  });

  it('answers a second check-in with the rejection, keeping the first', async () => {
    await callCheckIn({ shiftId: 'shift-1' });
    vi.setSystemTime(ictInstant('14:20'));

    expect(await callCheckIn({ shiftId: 'shift-1' })).toMatchObject({
      success: false,
      error: 'Already checked in.',
    });
    expect(store[0].checkInAt).toBe(ictInstant('14:11').toISOString());
  });
});

describe('check-out route', () => {
  const checkedIn = () =>
    buildShift({
      status: 'IN_PROGRESS',
      checkInAt: ictInstant('14:11').toISOString(),
    });

  beforeEach(() => {
    store = [checkedIn()];
    vi.setSystemTime(ictInstant('19:00'));
  });

  it('checks the member out with the note and returns the updated row', async () => {
    const result = await callCheckOut({
      shiftId: 'shift-1',
      crispNotesConfirmed: true,
      handoverNote: 'Two tickets left',
    });

    expect(result).toMatchObject({
      success: true,
      shift: {
        status: 'COMPLETED',
        workingMinutes: 300,
        handoverNote: 'Two tickets left',
        crispNotesConfirmed: true,
      },
    });
    expect(writesNamed('createShiftActivityLog')).toMatchObject([
      { data: { action: 'CHECK_OUT', actorMemberId: 'member-1' } },
    ]);
  });

  it('refuses a check-out the Crisp box did not confirm (AC-13)', async () => {
    const result = await callCheckOut({ shiftId: 'shift-1' });

    expect(result).toMatchObject({
      success: false,
      error:
        'Confirm that you have noted your open Chatwoot conversations before checking out.',
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('counts only a literal true as the confirmation', async () => {
    const result = await callCheckOut({
      shiftId: 'shift-1',
      crispNotesConfirmed: 'true',
    });

    expect(result).toMatchObject({ success: false });
  });

  it('ignores a handover note that is not text', async () => {
    const result = await callCheckOut({
      shiftId: 'shift-1',
      crispNotesConfirmed: true,
      handoverNote: 42,
    });

    expect(result).toMatchObject({ success: true });
    expect(store[0].handoverNote).toBeNull();
  });
});
