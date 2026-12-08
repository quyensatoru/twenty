import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ShiftMemberRow } from '../../../types/shift-member-row';
import { fetchShiftMember } from '../fetch-shift-member.util';
import { isLogicFunctionHttpResponse } from '../http-response.util';
import { readActor } from '../read-actor.util';
import { readShiftAccess } from '../read-shift-access.util';

vi.mock('../read-actor.util', () => ({ readActor: vi.fn() }));
vi.mock('../fetch-shift-member.util', () => ({ fetchShiftMember: vi.fn() }));
vi.mock('../create-app-client.util', () => ({ createAppClient: () => ({}) }));

const buildMember = (role: string): ShiftMemberRow => ({
  id: 'row-1',
  memberId: 'member-1',
  memberRole: role,
  crispName: null,
  mattermostUserId: null,
  isActive: true,
  leftAt: null,
});

const givenCaller = ({
  workspaceMemberId = 'member-1',
  permissionFlags = [],
  member = null,
}: {
  workspaceMemberId?: string | null;
  permissionFlags?: string[];
  member?: ShiftMemberRow | null;
}) => {
  vi.mocked(readActor).mockResolvedValue({
    workspaceMemberId,
    permissionFlags,
  });
  vi.mocked(fetchShiftMember).mockResolvedValue(member);
};

const expectForbidden = (result: unknown) => {
  expect(isLogicFunctionHttpResponse(result)).toBe(true);
  expect(result).toMatchObject({
    __twentyHttpResponse: true,
    status: 403,
    body: { success: false },
  });
  expect((result as { body: { error: string } }).body.error).not.toBe('');
};

describe('readShiftAccess', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('answers 403 to a user with no row and no admin flag, at every level', async () => {
    givenCaller({});

    for (const level of ['READ', 'MANAGE', 'SETTINGS_WRITE'] as const) {
      expectForbidden(
        await readShiftAccess({ workspaceMemberId: 'member-1' }, level),
      );
    }
  });

  it('answers 403 when the caller is not a workspace member at all', async () => {
    givenCaller({ workspaceMemberId: null, member: buildMember('ADMIN') });

    expectForbidden(await readShiftAccess({ workspaceMemberId: null }, 'READ'));
    expect(fetchShiftMember).not.toHaveBeenCalled();
  });

  it('lets a workspace admin without a row through as ADMIN', async () => {
    givenCaller({ permissionFlags: ['WORKSPACE_MEMBERS'] });

    expect(
      await readShiftAccess(
        { workspaceMemberId: 'member-1' },
        'SETTINGS_WRITE',
      ),
    ).toEqual({ workspaceMemberId: 'member-1', role: 'ADMIN', member: null });
  });

  it('lets a CS read but answers 403 at MANAGE and SETTINGS_WRITE (AC-2)', async () => {
    const member = buildMember('CS');
    givenCaller({ member });

    expect(
      await readShiftAccess({ workspaceMemberId: 'member-1' }, 'READ'),
    ).toEqual({ workspaceMemberId: 'member-1', role: 'CS', member });
    expectForbidden(
      await readShiftAccess({ workspaceMemberId: 'member-1' }, 'MANAGE'),
    );
    expectForbidden(
      await readShiftAccess(
        { workspaceMemberId: 'member-1' },
        'SETTINGS_WRITE',
      ),
    );
  });

  it('lets a MANAGER manage but answers 403 at SETTINGS_WRITE', async () => {
    givenCaller({ member: buildMember('MANAGER') });

    expect(
      await readShiftAccess({ workspaceMemberId: 'member-1' }, 'MANAGE'),
    ).toMatchObject({ role: 'MANAGER' });
    expectForbidden(
      await readShiftAccess(
        { workspaceMemberId: 'member-1' },
        'SETTINGS_WRITE',
      ),
    );
  });

  it('looks the row up by the actor id, which may come from the token', async () => {
    givenCaller({ workspaceMemberId: 'member-from-token' });

    await readShiftAccess({ workspaceMemberId: null }, 'READ');

    expect(readActor).toHaveBeenCalledWith(null);
    expect(fetchShiftMember).toHaveBeenCalledWith({}, 'member-from-token');
  });
});
