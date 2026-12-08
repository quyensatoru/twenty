import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import settingsSave from '../settings-save';
import { createLiveAppClient } from '../utils/__tests__/live-api-client';

vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(async () => ({
    workspaceMemberId: 'admin-1',
    role: 'ADMIN',
    member: null,
  })),
}));

let row: Record<string, unknown> | null;
let mutations: Record<string, { __args: Record<string, unknown> }>[];

const fakeClient: ApiClient = {
  query: vi.fn(async () => ({
    shiftSettings: { edges: row === null ? [] : [{ node: row }] },
  })),
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    mutations.push(request as (typeof mutations)[number]);

    const [name] = Object.keys(request);

    return { [name]: { id: 'setting-1' } };
  }),
};

vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => createLiveAppClient(fakeClient),
}));

const save = async (settings: unknown) =>
  (await settingsSave.config.handler(
    { body: { settings } } as never,
    { workspaceMemberId: 'admin-1' } as never,
  )) as Record<string, unknown>;

const writesNamed = (name: string) =>
  mutations
    .filter((mutation) => name in mutation)
    .map((mutation) => mutation[name].__args);

beforeEach(() => {
  vi.mocked(fakeClient.query).mockClear();
  mutations = [];
  row = { id: 'setting-1', minWeeklyHours: null, lateAfterMinutes: 8 };
});

describe('settings-save', () => {
  it('updates only the keys that changed and logs old to new', async () => {
    const result = await save({ minWeeklyHours: 30, lateAfterMinutes: 8 });

    expect(result).toMatchObject({ success: true });
    expect(writesNamed('updateShiftSetting')).toEqual([
      { id: 'setting-1', data: { minWeeklyHours: 30 } },
    ]);
    expect(writesNamed('createShiftActivityLog')).toEqual([
      {
        data: expect.objectContaining({
          actorMemberId: 'admin-1',
          action: 'SETTINGS_UPDATE',
          entity: 'shiftSetting',
          entityId: 'setting-1',
          oldValue: { minWeeklyHours: null },
          newValue: { minWeeklyHours: 30 },
        }),
      },
    ]);
  });

  it('stores null for an empty value so the default applies again', async () => {
    await save({ lateAfterMinutes: '' });

    expect(writesNamed('updateShiftSetting')).toEqual([
      { id: 'setting-1', data: { lateAfterMinutes: null } },
    ]);
    expect(writesNamed('createShiftActivityLog')[0]).toEqual({
      data: expect.objectContaining({
        oldValue: { lateAfterMinutes: 8 },
        newValue: { lateAfterMinutes: null },
      }),
    });
  });

  it('creates the single row when none exists yet', async () => {
    row = null;

    await save({ weeklyReportTime: '09:00' });

    expect(writesNamed('createShiftSetting')).toEqual([
      { data: { name: 'CS Shift settings', weeklyReportTime: '09:00' } },
    ]);
    expect(writesNamed('updateShiftSetting')).toEqual([]);
  });

  it('returns the merged settings with the defaults filled in', async () => {
    const result = await save({});

    expect(result).toMatchObject({
      success: true,
      settings: { minWeeklyHours: 29, lateAfterMinutes: 8 },
    });
  });

  it('writes nothing when nothing changed', async () => {
    await save({ lateAfterMinutes: 8 });

    expect(mutations).toEqual([]);
  });

  it('rejects a bad time or count before reading or writing anything', async () => {
    expect(await save({ weeklyReportTime: '8:30' })).toEqual({
      success: false,
      error: '{key} must be HH:mm.',
      values: { key: 'weeklyReportTime' },
    });
    expect(await save({ lateCancelHours: -1 })).toEqual({
      success: false,
      error: '{key} must be a non-negative whole number.',
      values: { key: 'lateCancelHours' },
    });
    expect(mutations).toEqual([]);
    expect(fakeClient.query).not.toHaveBeenCalled();
  });
});
