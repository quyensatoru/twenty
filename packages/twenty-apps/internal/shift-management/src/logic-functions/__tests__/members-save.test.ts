import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import membersSave from '../members-save';
import { notify } from '../utils/notify.util';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(async () => ({
    workspaceMemberId: 'admin-1',
    role: 'ADMIN',
    member: null,
  })),
}));
vi.mock('../utils/notify.util', () => ({ notify: vi.fn(async () => []) }));

const NOW = new Date('2026-12-07T05:30:20.000Z');

type FakeShift = {
  id: string;
  status: string;
  startsAt: string | null;
  memberId: string | null;
  date: string;
  templateCode: string;
};

const buildMemberRow = (
  overrides: Partial<ShiftMemberRow> = {},
): ShiftMemberRow => ({
  id: 'member-row-1',
  memberId: 'workspace-member-1',
  memberRole: 'CS',
  crispName: 'Lan',
  mattermostUserId: 'mm-lan',
  isActive: true,
  leftAt: null,
  ...overrides,
});

const buildShift = (overrides: Partial<FakeShift>): FakeShift => ({
  id: 'shift',
  status: 'UPCOMING',
  startsAt: '2026-12-08T07:00:00.000Z',
  memberId: 'workspace-member-1',
  date: '2026-12-08',
  templateCode: 'TC-TT-C',
  ...overrides,
});

type FakeState = { members: ShiftMemberRow[]; shifts: FakeShift[] };

let state: FakeState;
// Names of writes and notifications in the order they happened.
let events: string[];
// A mutation or notification name that throws once, then works.
let failOnce: string | null;
let mutations: Record<string, { __args: Record<string, unknown> }>[];

const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) => {
    if ('shiftMembers' in request) {
      return {
        shiftMembers: { edges: state.members.map((node) => ({ node })) },
      };
    }

    if ('workspaceMembers' in request) {
      return {
        workspaceMembers: {
          edges: [
            {
              node: {
                id: 'workspace-member-1',
                userEmail: 'lan@example.com',
                name: { firstName: 'Lan', lastName: 'Nguyen' },
              },
            },
          ],
        },
      };
    }

    const { filter } = (request.shifts as { __args: { filter: unknown } })
      .__args;
    const clauses = (
      filter as { and: Record<string, Record<string, string>>[] }
    ).and;
    const matches = state.shifts.filter((shift) =>
      clauses.every((clause) => {
        if (clause.memberId) {
          return shift.memberId === clause.memberId.eq;
        }

        return shift.startsAt !== null && shift.startsAt >= clause.startsAt.gte;
      }),
    );

    return { shifts: { edges: matches.map((node) => ({ node })) } };
  }),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    const [name, body] = Object.entries(request)[0] as [
      string,
      { __args: { data?: Record<string, unknown>; id?: string } },
    ];

    if (failOnce === name) {
      failOnce = null;
      throw new Error(`${name} failed`);
    }

    mutations.push(request as (typeof mutations)[number]);
    events.push(name);

    if (name === 'updateShift') {
      state.shifts = state.shifts.map((shift) =>
        shift.id === body.__args.id
          ? { ...shift, ...(body.__args.data as Partial<FakeShift>) }
          : shift,
      );
    }

    if (name === 'updateShiftMember') {
      state.members = [{ ...state.members[0], ...body.__args.data }];

      return { updateShiftMember: state.members[0] };
    }

    if (name === 'createShiftMember') {
      return {
        createShiftMember: { id: 'member-row-new', ...body.__args.data },
      };
    }

    return { [name]: { id: body.__args.id ?? 'log-1' } };
  }),
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));

const callRoute = async (body: Record<string, unknown>) =>
  (await membersSave.config.handler(
    { body } as never,
    { workspaceMemberId: 'admin-1' } as never,
  )) as Record<string, unknown>;

const mutationsNamed = (name: string) =>
  mutations
    .filter((mutation) => name in mutation)
    .map((mutation) => mutation[name].__args);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  mutations = [];
  events = [];
  failOnce = null;
  vi.mocked(notify).mockReset();
  vi.mocked(notify).mockImplementation(async () => {
    if (failOnce === 'notify') {
      failOnce = null;
      throw new Error('notify failed');
    }

    events.push('notify');

    return [];
  });
  state = { members: [buildMemberRow()], shifts: [] };
});

afterEach(() => {
  vi.useRealTimers();
});

describe('members-save deactivation (edge 3)', () => {
  it('turns future active shifts into UNFILLED with no member and keeps past ones', async () => {
    state.shifts = [
      buildShift({ id: 'future-upcoming' }),
      buildShift({ id: 'future-cancelled', status: 'CANCELLED' }),
      buildShift({ id: 'future-other-member', memberId: 'someone-else' }),
      buildShift({
        id: 'past',
        startsAt: '2026-12-06T07:00:00.000Z',
        status: 'COMPLETED',
      }),
      buildShift({ id: 'started-today', startsAt: '2026-12-07T01:00:00.000Z' }),
    ];

    const result = await callRoute({
      memberId: 'workspace-member-1',
      isActive: false,
    });

    expect(result).toMatchObject({ success: true, unfilledShiftCount: 1 });
    expect(mutationsNamed('updateShift')).toEqual([
      {
        id: 'future-upcoming',
        data: { status: 'UNFILLED', memberId: null },
      },
    ]);
  });

  it('marks the member inactive with the time they left', async () => {
    await callRoute({ memberId: 'workspace-member-1', isActive: false });

    expect(mutationsNamed('updateShiftMember')).toEqual([
      {
        id: 'member-row-1',
        data: {
          name: 'Lan Nguyen',
          isActive: false,
          leftAt: NOW.toISOString(),
        },
      },
    ]);
  });

  it('notifies the managers who stay once, keyed by member row and minute', async () => {
    state.shifts = [buildShift({ id: 'future-upcoming' })];

    await callRoute({ memberId: 'workspace-member-1', isActive: false });

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        kind: 'MEMBER_LEFT',
        recipients: 'MANAGERS',
        includeCtvGroup: false,
        actorMemberId: 'admin-1',
        dedupeKey: 'member-left:member-row-1:2026-12-07T05:30',
        excludedMemberIds: ['workspace-member-1'],
      }),
    );
  });

  it('logs the member change and the freed shifts, old to new', async () => {
    state.shifts = [buildShift({ id: 'future-upcoming' })];

    await callRoute({ memberId: 'workspace-member-1', isActive: false });

    const logs = mutationsNamed('createShiftActivityLog').map(
      (args) => args.data,
    );

    expect(logs).toEqual([
      expect.objectContaining({
        actorMemberId: 'admin-1',
        action: 'MEMBER_UPDATE',
        entity: 'shiftMember',
        entityId: 'member-row-1',
        oldValue: { isActive: true },
        newValue: { isActive: false },
      }),
      expect.objectContaining({
        action: 'MEMBER_LEFT_SHIFTS_UNFILLED',
        oldValue: {
          memberId: 'workspace-member-1',
          shifts: [{ id: 'future-upcoming', status: 'UPCOMING' }],
        },
        newValue: { memberId: null, status: 'UNFILLED' },
      }),
    ]);
  });

  it('still tells managers when the leaver has no future shift', async () => {
    const result = await callRoute({
      memberId: 'workspace-member-1',
      isActive: false,
    });

    expect(result).toMatchObject({ success: true, unfilledShiftCount: 0 });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(mutationsNamed('updateShift')).toEqual([]);
  });

  it('frees nothing and notifies nobody when the member stays active', async () => {
    state.shifts = [buildShift({ id: 'future-upcoming' })];

    await callRoute({ memberId: 'workspace-member-1', crispName: 'Lan N.' });

    expect(mutationsNamed('updateShift')).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
    expect(mutationsNamed('updateShiftMember')).toEqual([
      {
        id: 'member-row-1',
        data: { name: 'Lan Nguyen', crispName: 'Lan N.' },
      },
    ]);
  });

  it('clears leftAt when a member who left comes back', async () => {
    state.members = [
      buildMemberRow({ isActive: false, leftAt: '2026-11-01T00:00:00.000Z' }),
    ];

    await callRoute({ memberId: 'workspace-member-1', isActive: true });

    expect(mutationsNamed('updateShiftMember')).toEqual([
      {
        id: 'member-row-1',
        data: { name: 'Lan Nguyen', isActive: true, leftAt: null },
      },
    ]);
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('members-save role', () => {
  beforeEach(() => {
    state.members = [];
  });

  it('adds a new member with the memberRole sent', async () => {
    const result = await callRoute({
      memberId: 'workspace-member-1',
      memberRole: 'MANAGER',
    });

    expect(result).toMatchObject({ success: true });
    expect(mutationsNamed('createShiftMember')).toEqual([
      {
        data: expect.objectContaining({
          memberId: 'workspace-member-1',
          memberRole: 'MANAGER',
        }),
      },
    ]);
  });

  it('reads the role a tab loaded before the rename still posts', async () => {
    await callRoute({ memberId: 'workspace-member-1', role: 'MANAGER' });

    expect(mutationsNamed('createShiftMember')).toEqual([
      {
        data: expect.objectContaining({ memberRole: 'MANAGER' }),
      },
    ]);
    expect(mutationsNamed('createShiftMember')[0].data).not.toHaveProperty(
      'role',
    );
  });

  it('prefers memberRole when a body carries both keys', async () => {
    await callRoute({
      memberId: 'workspace-member-1',
      memberRole: 'ADMIN',
      role: 'MANAGER',
    });

    expect(mutationsNamed('createShiftMember')[0].data).toMatchObject({
      memberRole: 'ADMIN',
    });
  });

  it('changes the role of a stored member through the old key', async () => {
    state.members = [buildMemberRow()];

    await callRoute({ memberId: 'workspace-member-1', role: 'MANAGER' });

    expect(mutationsNamed('updateShiftMember')[0].data).toMatchObject({
      memberRole: 'MANAGER',
    });
  });

  it('still refuses a role that is not one of the three', async () => {
    expect(
      await callRoute({ memberId: 'workspace-member-1', role: 'OWNER' }),
    ).toMatchObject({
      success: false,
      error: 'Role must be ADMIN, MANAGER or CS.',
    });
    expect(mutationsNamed('createShiftMember')).toEqual([]);
  });
});

describe('members-save leave retries (edge 3)', () => {
  it('writes the member row last, after the shifts, the logs and the notification', async () => {
    state.shifts = [buildShift({ id: 'future-upcoming' })];

    await callRoute({ memberId: 'workspace-member-1', isActive: false });

    expect(events).toEqual([
      'updateShift',
      'createShiftActivityLog',
      'createShiftActivityLog',
      'notify',
      'updateShiftMember',
    ]);
  });

  it('keeps the member active when the notification fails, so a retry runs the leave again', async () => {
    state.shifts = [buildShift({ id: 'future-upcoming' })];
    failOnce = 'notify';

    expect(
      await callRoute({ memberId: 'workspace-member-1', isActive: false }),
    ).toEqual({ success: false, error: 'notify failed' });
    expect(mutationsNamed('updateShiftMember')).toEqual([]);
    expect(state.members[0].isActive).toBe(true);
    expect(state.shifts[0]).toMatchObject({
      status: 'UNFILLED',
      memberId: null,
    });
  });

  it('notifies managers on the retry after the notification failed once', async () => {
    state.shifts = [buildShift({ id: 'future-upcoming' })];
    failOnce = 'notify';

    await callRoute({ memberId: 'workspace-member-1', isActive: false });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(events).not.toContain('notify');

    const retry = await callRoute({
      memberId: 'workspace-member-1',
      isActive: false,
    });

    expect(retry).toMatchObject({ success: true });
    expect(events.filter((event) => event === 'notify')).toHaveLength(1);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        kind: 'MEMBER_LEFT',
        recipients: 'MANAGERS',
        dedupeKey: 'member-left:member-row-1:2026-12-07T05:30',
      }),
    );
    expect(state.members[0]).toMatchObject({
      isActive: false,
      leftAt: NOW.toISOString(),
    });
  });

  it('does not free the same shifts twice on the retry and words the notice so it stays true', async () => {
    state.shifts = [buildShift({ id: 'future-upcoming' })];
    failOnce = 'notify';

    await callRoute({ memberId: 'workspace-member-1', isActive: false });
    await callRoute({ memberId: 'workspace-member-1', isActive: false });

    expect(mutationsNamed('updateShift')).toHaveLength(1);
    expect(vi.mocked(notify).mock.calls[1][1].body).toBe(
      'Không còn phân ca sắp tới nào gán cho người này.',
    );
  });

  it('notifies on the retry when writing the member row failed after the notification', async () => {
    state.shifts = [buildShift({ id: 'future-upcoming' })];
    failOnce = 'updateShiftMember';

    expect(
      await callRoute({ memberId: 'workspace-member-1', isActive: false }),
    ).toEqual({ success: false, error: 'updateShiftMember failed' });
    expect(state.members[0].isActive).toBe(true);

    const retry = await callRoute({
      memberId: 'workspace-member-1',
      isActive: false,
    });

    expect(retry).toMatchObject({ success: true });
    expect(notify).toHaveBeenCalledTimes(2);
    expect(state.members[0].isActive).toBe(false);
  });

  it('is a no-op once the member row is inactive, with no second notification', async () => {
    await callRoute({ memberId: 'workspace-member-1', isActive: false });
    await callRoute({ memberId: 'workspace-member-1', isActive: false });

    expect(notify).toHaveBeenCalledTimes(1);
    expect(mutationsNamed('updateShiftMember')).toHaveLength(1);
  });
});

describe('members-save writes', () => {
  it('writes nothing when nothing changed', async () => {
    const result = await callRoute({
      memberId: 'workspace-member-1',
      memberRole: 'CS',
      crispName: 'Lan',
    });

    expect(result).toMatchObject({ success: true });
    expect(mutations).toEqual([]);
  });

  it('adds a member who has no row yet, as an active CS', async () => {
    state.members = [];

    const result = await callRoute({
      memberId: 'workspace-member-1',
      crispName: 'Lan',
    });

    expect(result).toMatchObject({ success: true });
    expect(mutationsNamed('createShiftMember')).toEqual([
      {
        data: {
          memberRole: 'CS',
          crispName: 'Lan',
          mattermostUserId: null,
          isActive: true,
          name: 'Lan Nguyen',
          memberId: 'workspace-member-1',
        },
      },
    ]);
  });

  it('refuses a workspace member that does not exist', async () => {
    state.members = [];

    expect(await callRoute({ memberId: 'ghost' })).toEqual({
      success: false,
      error: 'Workspace member not found.',
    });
    expect(mutations).toEqual([]);
  });

  it('requires a memberId', async () => {
    expect(await callRoute({ memberRole: 'CS' })).toEqual({
      success: false,
      error: 'memberId is required.',
    });
  });

  it('reports the warnings for the saved row', async () => {
    const result = await callRoute({
      memberId: 'workspace-member-1',
      mattermostUserId: '',
    });

    expect(result).toMatchObject({
      success: true,
      member: { warnings: ['NO_MATTERMOST'], name: 'Lan Nguyen' },
    });
  });
});

describe('members-save Mattermost link', () => {
  beforeEach(() => {
    state.members = [
      buildMemberRow(),
      buildMemberRow({
        id: 'member-row-2',
        memberId: 'workspace-member-2',
        crispName: 'Vy',
        mattermostUserId: 'mm-vy',
      }),
    ];
  });

  it('refuses an id another active member already has, naming that member', async () => {
    expect(
      await callRoute({
        memberId: 'workspace-member-2',
        mattermostUserId: ' mm-lan ',
      }),
    ).toEqual({
      success: false,
      error: 'This Mattermost user id is already linked to {name}.',
      values: { name: 'Lan Nguyen' },
    });
    expect(mutations).toEqual([]);
  });

  it('refuses a new member whose id is taken, falling back to the owner id for the name', async () => {
    state.members = [state.members[1]];

    expect(
      await callRoute({
        memberId: 'workspace-member-1',
        mattermostUserId: 'mm-vy',
      }),
    ).toEqual({
      success: false,
      error: 'This Mattermost user id is already linked to {name}.',
      values: { name: 'workspace-member-2' },
    });
    expect(mutations).toEqual([]);
  });

  it('accepts the id once its owner has left', async () => {
    state.members[0] = buildMemberRow({ isActive: false });

    const result = await callRoute({
      memberId: 'workspace-member-2',
      mattermostUserId: 'mm-lan',
    });

    expect(result).toMatchObject({ success: true });
  });

  it('lets a member keep their own id', async () => {
    const result = await callRoute({
      memberId: 'workspace-member-1',
      crispName: 'Lan N.',
    });

    expect(result).toMatchObject({ success: true });
  });

  it('lets an admin switch off a member whose id is shared', async () => {
    state.members[1] = { ...state.members[1], mattermostUserId: 'mm-lan' };

    const result = await callRoute({
      memberId: 'workspace-member-2',
      isActive: false,
    });

    expect(result).toMatchObject({ success: true });
  });
});
