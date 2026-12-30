import { describe, expect, it, vi } from 'vitest';

import {
  type LeadHubFetch,
  readLeadHubChanges,
  readLeadHubSettings,
} from '../lead-hub-api';

const SETTINGS = { apiUrl: 'https://hub.test/api/data/v1', token: 'lhb_x' };

const respond = (status: number, body: unknown) => ({
  status,
  json: async () => body,
});

describe('readLeadHubSettings', () => {
  it('needs a token', () => {
    expect(readLeadHubSettings({ LEAD_HUB_API_TOKEN: ' ' })).toBeNull();
  });

  it('defaults the URL and drops a trailing slash', () => {
    expect(
      readLeadHubSettings({
        LEAD_HUB_API_TOKEN: 'lhb_x',
        LEAD_HUB_API_URL: 'https://hub.test/v1/',
      }),
    ).toEqual({ apiUrl: 'https://hub.test/v1', token: 'lhb_x' });
    expect(readLeadHubSettings({ LEAD_HUB_API_TOKEN: 'lhb_x' })?.apiUrl).toBe(
      'https://leads.insight-snap.app/api/data/v1',
    );
  });
});

describe('readLeadHubChanges', () => {
  it('follows the cursor and keeps the first page markers', async () => {
    const fetchImpl = vi.fn<LeadHubFetch>(async (url) =>
      url.includes('cursor=c2')
        ? respond(200, {
            leads: [{ id: '2' }],
            next_cursor: null,
            deleted_ids: [],
            next_updated_since: '2026-12-30T03:00:00.000Z',
          })
        : respond(200, {
            leads: [{ id: '1' }],
            next_cursor: 'c2',
            deleted_ids: ['9'],
            next_updated_since: '2026-12-30T02:55:00.000Z',
          }),
    );
    const pages: unknown[] = [];

    const result = await readLeadHubChanges({
      settings: SETTINGS,
      resource: 'leads',
      updatedSince: '2026-12-30T02:00:00Z',
      fetchImpl,
      onPage: async (records) => {
        pages.push(records);
      },
    });

    expect(pages).toEqual([[{ id: '1' }], [{ id: '2' }]]);
    expect(result).toEqual({
      recordsRead: 2,
      deletedIds: ['9'],
      nextUpdatedSince: '2026-12-30T02:55:00.000Z',
    });
    expect(fetchImpl.mock.calls[1][0]).toContain('updated_since=');
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer lhb_x',
    );
  });

  it('ignores deleted ids on a first sync', async () => {
    const result = await readLeadHubChanges({
      settings: SETTINGS,
      resource: 'calls',
      updatedSince: null,
      fetchImpl: async () =>
        respond(200, {
          calls: [],
          next_cursor: null,
          deleted_ids: ['9'],
          next_updated_since: 'x',
        }),
      onPage: async () => {},
    });

    expect(result.deletedIds).toEqual([]);
  });

  it('waits once on 429, then gives up with the API error', async () => {
    const wait = vi.fn(async () => {});
    const fetchImpl = vi.fn<LeadHubFetch>(async () =>
      respond(429, { error: 'Too many requests' }),
    );

    await expect(
      readLeadHubChanges({
        settings: SETTINGS,
        resource: 'calls',
        updatedSince: null,
        fetchImpl,
        wait,
        onPage: async () => {},
      }),
    ).rejects.toThrow('Lead Hub calls answered 429: Too many requests');
    expect(wait).toHaveBeenCalledWith(60_000);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
