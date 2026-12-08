import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApiClient } from '../../types/api-client';
import holidaysSave from '../holidays-save';
import membersSave from '../members-save';
import seedDefaults from '../seed-defaults';
import settingsGet from '../settings-get';
import settingsSave from '../settings-save';
import templatesDelete from '../templates-delete';
import templatesSave from '../templates-save';
import { forbidden } from '../utils/http-response.util';
import { readShiftAccess } from '../utils/read-shift-access.util';

const touchedClient: ApiClient = {
  query: vi.fn(async () => ({})),
  mutation: vi.fn(async () => ({})),
};

vi.mock('../utils/read-shift-access.util', () => ({
  readShiftAccess: vi.fn(),
}));
vi.mock('../utils/create-app-client.util', () => ({
  createAppClient: () => touchedClient,
}));

const ROUTES = [
  ['settings-get', settingsGet, 'MANAGE'],
  ['settings-save', settingsSave, 'SETTINGS_WRITE'],
  ['templates-save', templatesSave, 'SETTINGS_WRITE'],
  ['templates-delete', templatesDelete, 'SETTINGS_WRITE'],
  ['holidays-save', holidaysSave, 'SETTINGS_WRITE'],
  ['members-save', membersSave, 'SETTINGS_WRITE'],
  ['seed-defaults', seedDefaults, 'SETTINGS_WRITE'],
] as const;

describe.each(ROUTES)('%s access', (_name, route, expectedLevel) => {
  beforeEach(() => {
    vi.mocked(touchedClient.query).mockClear();
    vi.mocked(touchedClient.mutation).mockClear();
    vi.mocked(readShiftAccess).mockReset();
  });

  it(`asks for ${expectedLevel} and answers a denial with the 403, touching no data`, async () => {
    const denial = forbidden('You do not have permission to do this.');

    vi.mocked(readShiftAccess).mockResolvedValue(denial);

    const result = await route.config.handler(
      { body: { id: 'anything', memberId: 'anything' } } as never,
      { workspaceMemberId: 'cs-member' } as never,
    );

    expect(result).toBe(denial);
    expect(readShiftAccess).toHaveBeenCalledWith(
      { workspaceMemberId: 'cs-member' },
      expectedLevel,
    );
    expect(touchedClient.query).not.toHaveBeenCalled();
    expect(touchedClient.mutation).not.toHaveBeenCalled();
  });
});

describe('route paths', () => {
  it('serves every route under /cs-shift/ with the method the brief names', () => {
    expect(
      ROUTES.map(([, route]) => [
        route.config.httpRouteTriggerSettings?.path,
        route.config.httpRouteTriggerSettings?.httpMethod,
      ]),
    ).toEqual([
      ['/cs-shift/settings', 'GET'],
      ['/cs-shift/settings/save', 'POST'],
      ['/cs-shift/templates/save', 'POST'],
      ['/cs-shift/templates/delete', 'POST'],
      ['/cs-shift/holidays/save', 'POST'],
      ['/cs-shift/members/save', 'POST'],
      ['/cs-shift/seed-defaults', 'POST'],
    ]);
  });
});
