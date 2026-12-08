import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import settingsGet from '../settings-get';
import { createCrispPageFake } from '../utils/__tests__/crisp-rest-fake';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';
import { requestCrispPage } from '../utils/request-crisp-page.util';

vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(async () => ({
    workspaceMemberId: 'manager-1',
    role: 'MANAGER',
    member: null,
  })),
}));

let crispMessagesFail: boolean;

vi.mock('../utils/request-crisp-page.util', () => ({
  requestCrispPage: vi.fn(),
}));

const fakeClient: ApiClient = {
  query: vi.fn(async (request: Record<string, unknown>) => {
    const [objectName] = Object.keys(request);

    switch (objectName) {
      case 'shiftSettings':
        return {
          shiftSettings: {
            edges: [
              {
                node: {
                  id: 'setting-1',
                  minWeeklyHours: 31,
                  crispSyncedAt: '2026-12-07T04:05:00.000Z',
                  crispCursorAt: '2026-12-07T04:00:00.000Z',
                },
              },
            ],
          },
        };
      case 'shiftTemplates':
        return {
          shiftTemplates: {
            edges: [
              {
                node: {
                  id: 'template-1',
                  code: 'TC-TT-C',
                  fixedMemberIds: null,
                  allowedMemberIds: null,
                },
              },
            ],
          },
        };
      case 'specialDays':
        return {
          specialDays: {
            edges: [{ node: { id: 'holiday-1', date: '2026-09-02' } }],
          },
        };
      case 'shiftMembers':
        return {
          shiftMembers: {
            edges: [
              {
                node: {
                  id: 'row-1',
                  memberId: 'workspace-member-1',
                  memberRole: 'CS',
                  crispName: null,
                  mattermostUserId: null,
                  isActive: true,
                  leftAt: null,
                },
              },
            ],
          },
        };
      case 'workspaceMembers':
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
      default:
        throw new Error(`Unexpected query ${objectName}`);
    }
  }),
  mutation: vi.fn(),
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));

const load = async () =>
  (await settingsGet.config.handler(
    {} as never,
    { workspaceMemberId: 'manager-1' } as never,
  )) as Record<string, unknown>;

beforeEach(() => {
  vi.mocked(fakeClient.query).mockClear();
  crispMessagesFail = false;
  vi.mocked(requestCrispPage).mockReset();
  vi.mocked(requestCrispPage).mockImplementation(async (request) => {
    if (crispMessagesFail) {
      throw new Error('Object crispMessage does not exist');
    }

    return createCrispPageFake(() => ({
      crispMessages: [
        { id: 'message-1', createdAt: '2026-12-07T04:00:00.000Z' },
        { id: 'message-0', createdAt: '2026-12-06T04:00:00.000Z' },
      ],
    }))(request);
  });
  vi.stubEnv('MATTERMOST_BASE_URL', 'https://chat.secret-host.example');
  vi.stubEnv('MATTERMOST_BOT_TOKEN', 'secret-bot-token');
  vi.stubEnv('MATTERMOST_CTV_CHANNEL_ID', '');
  vi.stubEnv('MATTERMOST_COMMAND_TOKEN', 'secret-command-token');
  vi.stubEnv('CRM_BASE_URL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('settings-get', () => {
  it('returns settings, templates, holidays, members and connections', async () => {
    const result = await load();

    expect(result).toMatchObject({
      success: true,
      settings: { minWeeklyHours: 31, lateAfterMinutes: 5 },
      templates: [
        { id: 'template-1', fixedMemberIds: [], allowedMemberIds: [] },
      ],
      holidays: [{ id: 'holiday-1' }],
      workspaceMembers: [{ id: 'workspace-member-1', name: 'Lan Nguyen' }],
    });
  });

  it('shows each member with the name and the warnings for a missing Crisp name and Mattermost link', async () => {
    const result = await load();

    expect(result.members).toEqual([
      expect.objectContaining({
        id: 'row-1',
        name: 'Lan Nguyen',
        email: 'lan@example.com',
        warnings: ['NO_CRISP_NAME', 'NO_MATTERMOST'],
      }),
    ]);
  });

  // The live API reads the unset ids back as ''; the screen shows "Linked"
  // for anything but null.
  it('answers null for a member with no Mattermost id or Crisp name', async () => {
    const result = await load();

    expect(result.members).toEqual([
      expect.objectContaining({ mattermostUserId: null, crispName: null }),
    ]);
  });

  it('reports which variables are set as booleans, the last Crisp data time and the sync state', async () => {
    const result = await load();

    expect(result.connections).toEqual({
      mattermostBaseUrl: true,
      mattermostBotToken: true,
      mattermostCtvChannel: false,
      mattermostCommandToken: true,
      crmBaseUrl: false,
      lastCrispDataAt: '2026-12-07T04:00:00.000Z',
      crispSyncedAt: '2026-12-07T04:05:00.000Z',
      crispCursorAt: '2026-12-07T04:00:00.000Z',
    });
  });

  it('never puts a variable value in the response', async () => {
    const serialized = JSON.stringify(await load());

    expect(serialized).not.toContain('secret-bot-token');
    expect(serialized).not.toContain('secret-command-token');
    expect(serialized).not.toContain('secret-host');
  });

  it('reads the settings row once', async () => {
    await load();

    expect(
      vi
        .mocked(fakeClient.query)
        .mock.calls.filter(([request]) => 'shiftSettings' in request),
    ).toHaveLength(1);
  });

  it('reads crispMessage only as a newest-first single-row REST read', async () => {
    await load();

    expect(requestCrispPage).toHaveBeenCalledTimes(1);
    expect(requestCrispPage).toHaveBeenCalledWith({
      objectName: 'crispMessages',
      orderBy: [{ createdAt: 'DescNullsLast' }],
      limit: 1,
    });
    expect(fakeClient.mutation).not.toHaveBeenCalled();
  });

  it('still loads when the Crisp object is not there, with no Crisp data time', async () => {
    crispMessagesFail = true;

    const result = await load();

    expect(result).toMatchObject({
      success: true,
      connections: { lastCrispDataAt: null },
    });
  });
});
