import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type LeadHubFetch } from '../lead-hub-api';
import { computeLeadRecordId } from '../map-lead-hub-records';
import { computeProspectId } from '../prospect-id';
import {
  EMPTY_LEAD_HUB_SYNC_STATE,
  type LeadHubSyncState,
  syncLeadHub,
} from '../sync-lead-hub';

vi.mock('../execute-with-retry', () => ({
  executeWithRetry: (operation: () => unknown) => operation(),
}));

type Row = Record<string, unknown> & { id: string };

const SETTINGS = { apiUrl: 'https://hub.test', token: 'lhb_x' };
const KNOWN_SHOP = 'known.myshopify.com';
const NEW_SHOP = 'new.myshopify.com';
const KNOWN_PROSPECT_ID = computeProspectId(KNOWN_SHOP) as string;
const NEW_PROSPECT_ID = computeProspectId(NEW_SHOP) as string;

const page = (rows: unknown[]) => ({
  edges: rows.map((node) => ({ node })),
  pageInfo: { hasNextPage: false, endCursor: '' },
});

let tables: Record<string, Map<string, Row>>;
let deletions: Record<string, unknown>[];

const includes = (filter: unknown, value: unknown) =>
  typeof value === 'string' && JSON.stringify(filter).includes(`"${value}"`);

const client = {
  query: async <TResult>(request: Record<string, unknown>) => {
    const [name] = Object.keys(request);
    const { filter } = (request[name] as { __args: { filter: unknown } })
      .__args;
    const rows = [...(tables[name]?.values() ?? [])];
    const serialized = JSON.stringify(filter ?? {});

    const matches = (row: Row): boolean => {
      if (name === 'workspaceMembers') {
        return true;
      }

      if (name === 'bdCalls' && serialized.includes('"is":"NULL"')) {
        return (
          (row.leadHubId === null || row.leadHubId === '') &&
          (includes(filter, row.prospectId) || includes(filter, row.partnerId))
        );
      }

      if (name === 'bdCalls') {
        return includes(filter, row.leadHubId);
      }

      if (name === 'bdPartners') {
        return includes(
          filter,
          (row.email as { primaryEmail: string } | undefined)?.primaryEmail,
        );
      }

      return includes(filter, row.id);
    };

    return { [name]: page(rows.filter(matches)) } as TResult;
  },
  mutation: vi.fn(async (request: Record<string, unknown>) => {
    const [name] = Object.keys(request);
    const args = (request[name] as { __args: Record<string, unknown> }).__args;
    const plural: Record<string, string> = {
      createProspects: 'prospects',
      createBdLeads: 'bdLeads',
      createBdCalls: 'bdCalls',
    };

    if (name.startsWith('delete')) {
      deletions.push({ [name]: args.filter });

      return { [name]: [] };
    }

    const table = tables[plural[name]];

    for (const row of args.data as Row[]) {
      table.set(row.id, { ...table.get(row.id), ...row });
    }

    return {};
  }),
};

const leadHub = (responses: Record<string, unknown>): LeadHubFetch =>
  vi.fn(async (url: string) => {
    const resource = url.includes('/leads') ? 'leads' : 'calls';

    return { status: 200, json: async () => responses[resource] };
  });

const createStore = (initial: LeadHubSyncState = EMPTY_LEAD_HUB_SYNC_STATE) => {
  let state = initial;

  return {
    read: async () => state,
    write: vi.fn(async (next: LeadHubSyncState) => {
      state = next;
    }),
    get current() {
      return state;
    },
  };
};

const leadHubCall = (overrides: Record<string, unknown>) => ({
  call_id: 'call-1',
  title: 'Demo',
  status: 'joined',
  scheduled_start: '2026-12-29T03:00:00.000Z',
  scheduled_end: null,
  started_at: null,
  duration_sec: null,
  host_email: 'BD@example.com',
  guest_name: 'Jane',
  guest_email: 'jane@agency.com',
  shop: null,
  app: 'mida',
  source: 'booking',
  one_line: null,
  follow_up_plan: [],
  url: 'https://hub.test/calls/call-1',
  updated_at: '2026-12-29T04:00:00.000Z',
  ...overrides,
});

beforeEach(() => {
  deletions = [];
  client.mutation.mockClear();
  tables = {
    workspaceMembers: new Map([
      ['member-1', { id: 'member-1', userEmail: 'bd@example.com' }],
    ]),
    prospects: new Map([
      [KNOWN_PROSPECT_ID, { id: KNOWN_PROSPECT_ID, shopName: 'Known' }],
    ]),
    bdPartners: new Map([
      [
        'partner-1',
        { id: 'partner-1', email: { primaryEmail: 'jane@agency.com' } },
      ],
    ]),
    bdLeads: new Map(),
    bdCalls: new Map(),
  };
});

describe('syncLeadHub', () => {
  it('does nothing without a token', async () => {
    const store = createStore();

    expect(await syncLeadHub({ client, settings: null, store })).toEqual({
      skipped: 'no-token',
    });
    expect(store.write).not.toHaveBeenCalled();
  });

  it('writes leads, creates missing shops and saves the cursor', async () => {
    const store = createStore();

    const summary = await syncLeadHub({
      client,
      settings: SETTINGS,
      store,
      fetchImpl: leadHub({
        leads: {
          leads: [
            {
              id: '1',
              shop: KNOWN_SHOP,
              shop_name: 'Known',
              app: 'mida',
              holder_email: 'bd@example.com',
              status: 'claimed',
              updated_at: 'x',
            },
            {
              id: '2',
              shop: NEW_SHOP,
              shop_name: 'New shop',
              app: null,
              holder_email: 'bd@example.com',
              status: 'paid',
              updated_at: 'x',
            },
          ],
          next_cursor: null,
          deleted_ids: [],
          next_updated_since: '2026-12-30T02:55:00.000Z',
        },
        calls: {
          calls: [],
          next_cursor: null,
          deleted_ids: [],
          next_updated_since: '2026-12-30T02:56:00.000Z',
        },
      }),
    });

    expect(summary).toMatchObject({
      leads: { recordsRead: 2, recordsWritten: 2, prospectsCreated: 1 },
    });
    expect(tables.prospects.get(NEW_PROSPECT_ID)).toMatchObject({
      domain: NEW_SHOP,
      shopName: 'New shop',
      ownerId: 'member-1',
    });
    expect(tables.prospects.get(KNOWN_PROSPECT_ID)).not.toHaveProperty(
      'ownerId',
    );
    expect(tables.bdLeads.get(computeLeadRecordId('2'))).toMatchObject({
      status: 'PAID',
      prospectId: NEW_PROSPECT_ID,
      ownerId: 'member-1',
    });
    expect(store.current.leads.updatedSince).toBe('2026-12-30T02:55:00.000Z');
    expect(store.current.calls.updatedSince).toBe('2026-12-30T02:56:00.000Z');
  });

  it('adopts the call BD logged the same day and matches the guest by email', async () => {
    tables.bdCalls.set('manual', {
      id: 'manual',
      leadHubId: '',
      partnerId: 'partner-1',
      prospectId: null,
      status: 'SCHEDULED',
      heldAt: '2026-12-29T09:00:00.000Z',
      summary: 'Notes from BD',
      nextStep: '',
      ownerId: null,
    });

    await syncLeadHub({
      client,
      settings: SETTINGS,
      store: createStore(),
      fetchImpl: leadHub({
        leads: {
          leads: [],
          next_cursor: null,
          deleted_ids: [],
          next_updated_since: null,
        },
        calls: {
          calls: [leadHubCall({ follow_up_plan: ['Send pricing'] })],
          next_cursor: null,
          deleted_ids: [],
          next_updated_since: 'y',
        },
      }),
    });

    expect(tables.bdCalls.size).toBe(1);
    expect(tables.bdCalls.get('manual')).toMatchObject({
      leadHubId: 'call-1',
      status: 'HELD',
      partnerId: 'partner-1',
      summary: 'Notes from BD',
      nextStep: 'Send pricing',
      ownerId: 'member-1',
    });
  });

  it('removes what Lead Hub reports as deleted', async () => {
    await syncLeadHub({
      client,
      settings: SETTINGS,
      store: createStore({
        leads: { updatedSince: 'a', lastSyncedAt: null, lastError: null },
        calls: { updatedSince: 'b', lastSyncedAt: null, lastError: null },
      }),
      fetchImpl: leadHub({
        leads: {
          leads: [],
          next_cursor: null,
          deleted_ids: ['7'],
          next_updated_since: 'c',
        },
        calls: {
          calls: [],
          next_cursor: null,
          deleted_ids: ['call-9'],
          next_updated_since: 'd',
        },
      }),
    });

    expect(deletions).toEqual([
      { deleteBdLeads: { id: { in: [computeLeadRecordId('7')] } } },
      { deleteBdCalls: { leadHubId: { in: ['call-9'] } } },
    ]);
  });

  it('keeps the old cursor when a page fails', async () => {
    const store = createStore({
      leads: { updatedSince: 'old', lastSyncedAt: null, lastError: null },
      calls: { updatedSince: 'old', lastSyncedAt: null, lastError: null },
    });

    const summary = await syncLeadHub({
      client,
      settings: SETTINGS,
      store,
      wait: async () => {},
      fetchImpl: async () => ({
        status: 401,
        json: async () => ({ error: 'Invalid token' }),
      }),
    });

    expect(summary).toMatchObject({
      leads: { error: 'Lead Hub leads answered 401: Invalid token' },
    });
    expect(store.current.leads).toEqual({
      updatedSince: 'old',
      lastSyncedAt: null,
      lastError: 'Lead Hub leads answered 401: Invalid token',
    });
  });
});
