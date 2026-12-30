import { type Connection } from './api-types';
import { chunk } from './chunk';
import { executeWithRetry } from './execute-with-retry';
import {
  type LeadHubCall,
  type LeadHubFetch,
  type LeadHubLead,
  type LeadHubResource,
  type LeadHubSettings,
  readLeadHubChanges,
} from './lead-hub-api';
import {
  type CallContact,
  computeLeadRecordId,
  type ExistingCall,
  getCallInstant,
  getIctDayRange,
  toCallRecord,
  toLeadRecord,
} from './map-lead-hub-records';
import { matchOutreachContacts } from './match-outreach-contacts';
import { normalizeDomain } from './normalize-domain';
import { type OutreachClient } from './outreach-client';
import { computeProspectId } from './prospect-id';

const LOOKUP_CHUNK_SIZE = 50;
const WRITE_BATCH_SIZE = 50;
const MEMBER_PAGE_SIZE = 200;

export type LeadHubResourceState = {
  updatedSince: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
};

export type LeadHubSyncState = Record<LeadHubResource, LeadHubResourceState>;

export type LeadHubStateStore = {
  read: () => Promise<LeadHubSyncState>;
  write: (state: LeadHubSyncState) => Promise<void>;
};

export type LeadHubResourceSummary = {
  recordsRead: number;
  recordsWritten: number;
  recordsDeleted: number;
  prospectsCreated: number;
  error: string | null;
};

export type LeadHubSyncSummary =
  { skipped: 'no-token' } | Record<LeadHubResource, LeadHubResourceSummary>;

const EMPTY_RESOURCE_STATE: LeadHubResourceState = {
  updatedSince: null,
  lastSyncedAt: null,
  lastError: null,
};

export const EMPTY_LEAD_HUB_SYNC_STATE: LeadHubSyncState = {
  leads: EMPTY_RESOURCE_STATE,
  calls: EMPTY_RESOURCE_STATE,
};

const EXISTING_CALL_SELECTION = {
  id: true,
  status: true,
  heldAt: true,
  summary: true,
  nextStep: true,
  ownerId: true,
  prospectId: true,
  partnerId: true,
};

type ExistingCallRow = ExistingCall & { leadHubId: string | null };

type SyncContext = {
  client: OutreachClient;
  memberIdByEmail: Map<string, string>;
};

type PageResult = { written: number; prospectsCreated: number };

const readErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const fetchMemberIdByEmail = async (
  client: OutreachClient,
): Promise<Map<string, string>> => {
  const { workspaceMembers } = await executeWithRetry(() =>
    client.query<{
      workspaceMembers: Connection<{ id: string; userEmail: string | null }>;
    }>({
      workspaceMembers: {
        __args: { first: MEMBER_PAGE_SIZE },
        edges: { node: { id: true, userEmail: true } },
      },
    }),
  );

  return new Map(
    workspaceMembers.edges
      .filter(({ node }) => node.userEmail)
      .map(({ node }) => [(node.userEmail ?? '').toLowerCase(), node.id]),
  );
};

const findMemberId = (
  memberIdByEmail: Map<string, string>,
  email: string | null,
): string | null =>
  email ? (memberIdByEmail.get(email.trim().toLowerCase()) ?? null) : null;

type ShopToEnsure = { shop: string; shopName: string; ownerId: string | null };

const createProspects = async (
  client: OutreachClient,
  rows: Record<string, unknown>[],
): Promise<Set<string>> => {
  const created = new Set<string>();

  for (const batch of chunk(rows, WRITE_BATCH_SIZE)) {
    try {
      await executeWithRetry(() =>
        client.mutation({
          createProspects: { __args: { data: batch, upsert: true }, id: true },
        }),
      );
      batch.forEach((row) => created.add(row.id as string));
    } catch {
      // One bad row (a soft-deleted shop holding the domain) must not keep the
      // rest of the batch, or the leads, from syncing.
      for (const row of batch) {
        try {
          await executeWithRetry(() =>
            client.mutation({
              createProspect: { __args: { data: row, upsert: true }, id: true },
            }),
          );
          created.add(row.id as string);
        } catch {
          continue;
        }
      }
    }
  }

  return created;
};

// The prospect id comes from the shop domain, so a shop Lead Hub knows and the
// CRM does not is created here and lands on the same row the merchant sync
// would use. The owner is only set on a shop created now.
export const ensureProspects = async (
  client: OutreachClient,
  shops: ShopToEnsure[],
): Promise<{ prospectIdByShop: Map<string, string>; created: number }> => {
  const wanted = new Map<
    string,
    ShopToEnsure & { id: string; domain: string }
  >();

  for (const shop of shops) {
    const domain = normalizeDomain(shop.shop);
    const id = domain === null ? null : computeProspectId(domain);

    if (domain !== null && id !== null && !wanted.has(shop.shop)) {
      wanted.set(shop.shop, { ...shop, id, domain });
    }
  }

  const existingIds = new Set<string>();

  for (const ids of chunk(
    [...new Set([...wanted.values()].map(({ id }) => id))],
    LOOKUP_CHUNK_SIZE,
  )) {
    const { prospects } = await executeWithRetry(() =>
      client.query<{ prospects: Connection<{ id: string }> }>({
        prospects: {
          __args: { filter: { id: { in: ids } }, first: ids.length },
          edges: { node: { id: true } },
        },
      }),
    );

    prospects.edges.forEach(({ node }) => existingIds.add(node.id));
  }

  const missing = new Map<string, Record<string, unknown>>();

  for (const { id, domain, shopName, ownerId } of wanted.values()) {
    if (!existingIds.has(id) && !missing.has(id)) {
      missing.set(id, { id, domain, shopName: shopName || domain, ownerId });
    }
  }

  const created = await createProspects(client, [...missing.values()]);
  const prospectIdByShop = new Map<string, string>();

  for (const [shop, { id }] of wanted) {
    if (existingIds.has(id) || created.has(id)) {
      prospectIdByShop.set(shop, id);
    }
  }

  return { prospectIdByShop, created: created.size };
};

const syncLeadPage = async (
  { client, memberIdByEmail }: SyncContext,
  leads: LeadHubLead[],
): Promise<PageResult> => {
  const { prospectIdByShop, created } = await ensureProspects(
    client,
    leads.flatMap((lead) =>
      lead.shop
        ? [
            {
              shop: lead.shop,
              shopName: lead.shop_name ?? '',
              ownerId: findMemberId(memberIdByEmail, lead.holder_email),
            },
          ]
        : [],
    ),
  );
  const records = leads.map((lead) =>
    toLeadRecord(lead, {
      prospectId: lead.shop ? (prospectIdByShop.get(lead.shop) ?? null) : null,
      ownerId: findMemberId(memberIdByEmail, lead.holder_email),
    }),
  );

  for (const batch of chunk(records, WRITE_BATCH_SIZE)) {
    await executeWithRetry(() =>
      client.mutation({
        createBdLeads: { __args: { data: batch, upsert: true }, id: true },
      }),
    );
  }

  return { written: records.length, prospectsCreated: created };
};

const readCallsByLeadHubId = async (
  client: OutreachClient,
  leadHubIds: string[],
): Promise<Map<string, ExistingCallRow>> => {
  const callByLeadHubId = new Map<string, ExistingCallRow>();

  for (const ids of chunk(leadHubIds, LOOKUP_CHUNK_SIZE)) {
    const { bdCalls } = await executeWithRetry(() =>
      client.query<{ bdCalls: Connection<ExistingCallRow> }>({
        bdCalls: {
          __args: { filter: { leadHubId: { in: ids } }, first: ids.length * 2 },
          edges: { node: { ...EXISTING_CALL_SELECTION, leadHubId: true } },
        },
      }),
    );

    for (const { node } of bdCalls.edges) {
      if (node.leadHubId && !callByLeadHubId.has(node.leadHubId)) {
        callByLeadHubId.set(node.leadHubId, node);
      }
    }
  }

  return callByLeadHubId;
};

// A call BD logged by hand for the same contact on the same Vietnam day is the
// one Lead Hub reports; it is taken over instead of logged twice.
const findAdoptableCall = async (
  client: OutreachClient,
  contact: CallContact,
  instant: string,
  adoptedIds: Set<string>,
): Promise<ExistingCall | null> => {
  const { start, end } = getIctDayRange(instant);
  const contactFilter =
    'prospectId' in contact
      ? { prospectId: { eq: contact.prospectId } }
      : { partnerId: { eq: contact.partnerId } };
  const { bdCalls } = await executeWithRetry(() =>
    client.query<{ bdCalls: Connection<ExistingCall> }>({
      bdCalls: {
        __args: {
          filter: {
            and: [
              // Existing rows got '' when the field was added, new ones null.
              {
                or: [{ leadHubId: { is: 'NULL' } }, { leadHubId: { eq: '' } }],
              },
              contactFilter,
              { heldAt: { gte: start } },
              { heldAt: { lt: end } },
            ],
          },
          first: 10,
          orderBy: [{ heldAt: 'AscNullsLast' }],
        },
        edges: { node: EXISTING_CALL_SELECTION },
      },
    }),
  );

  return (
    bdCalls.edges
      .map(({ node }) => node)
      .find(({ id }) => !adoptedIds.has(id)) ?? null
  );
};

const hasContact = (call: ExistingCall | null) =>
  call !== null && (call.prospectId !== null || call.partnerId !== null);

const syncCallPage = async (
  { client, memberIdByEmail }: SyncContext,
  calls: LeadHubCall[],
): Promise<PageResult> => {
  const existingByLeadHubId = await readCallsByLeadHubId(
    client,
    calls.map(({ call_id }) => call_id),
  );
  const { prospectIdByShop, created } = await ensureProspects(
    client,
    calls.flatMap((call) =>
      call.shop
        ? [
            {
              shop: call.shop,
              shopName: '',
              ownerId: findMemberId(memberIdByEmail, call.host_email),
            },
          ]
        : [],
    ),
  );
  const contactByEmail = await matchOutreachContacts(
    client,
    calls.flatMap((call) =>
      !call.shop &&
      call.guest_email &&
      !hasContact(existingByLeadHubId.get(call.call_id) ?? null)
        ? [call.guest_email.trim().toLowerCase()]
        : [],
    ),
  );
  const adoptedIds = new Set<string>();
  const records: Record<string, unknown>[] = [];

  for (const call of calls) {
    const known = existingByLeadHubId.get(call.call_id) ?? null;
    const shopProspectId = call.shop
      ? (prospectIdByShop.get(call.shop) ?? null)
      : null;
    const emailContact =
      call.guest_email && !hasContact(known)
        ? contactByEmail.get(call.guest_email.trim().toLowerCase())
        : undefined;
    const contact: CallContact | null =
      shopProspectId !== null
        ? { prospectId: shopProspectId }
        : emailContact === undefined
          ? null
          : emailContact.type === 'partner'
            ? { partnerId: emailContact.id }
            : { prospectId: emailContact.id };
    const instant = getCallInstant(call);
    const adopted =
      known === null && contact !== null && instant !== null
        ? await findAdoptableCall(client, contact, instant, adoptedIds)
        : null;

    if (adopted !== null) {
      adoptedIds.add(adopted.id);
    }

    records.push(
      toCallRecord(call, {
        existing: known ?? adopted,
        contact,
        ownerId: findMemberId(memberIdByEmail, call.host_email),
      }),
    );
  }

  for (const batch of chunk(records, WRITE_BATCH_SIZE)) {
    await executeWithRetry(() =>
      client.mutation({
        createBdCalls: { __args: { data: batch, upsert: true }, id: true },
      }),
    );
  }

  return { written: records.length, prospectsCreated: created };
};

const deleteRemoved = async (
  client: OutreachClient,
  resource: LeadHubResource,
  leadHubIds: string[],
): Promise<number> => {
  let deleted = 0;

  for (const ids of chunk(leadHubIds, LOOKUP_CHUNK_SIZE)) {
    const result = (await executeWithRetry(() =>
      client.mutation(
        resource === 'leads'
          ? {
              deleteBdLeads: {
                __args: {
                  filter: { id: { in: ids.map(computeLeadRecordId) } },
                },
                id: true,
              },
            }
          : {
              deleteBdCalls: {
                __args: { filter: { leadHubId: { in: ids } } },
                id: true,
              },
            },
      ),
    )) as Record<string, { id: string }[] | undefined> | undefined;

    deleted +=
      result?.[resource === 'leads' ? 'deleteBdLeads' : 'deleteBdCalls']
        ?.length ?? 0;
  }

  return deleted;
};

const syncResource = async <TRecord>({
  context,
  settings,
  resource,
  state,
  syncPage,
  fetchImpl,
  wait,
  now,
}: {
  context: SyncContext;
  settings: LeadHubSettings;
  resource: LeadHubResource;
  state: LeadHubResourceState;
  syncPage: (context: SyncContext, records: TRecord[]) => Promise<PageResult>;
  fetchImpl?: LeadHubFetch;
  wait?: (milliseconds: number) => Promise<void>;
  now: () => Date;
}): Promise<{
  state: LeadHubResourceState;
  summary: LeadHubResourceSummary;
}> => {
  const summary: LeadHubResourceSummary = {
    recordsRead: 0,
    recordsWritten: 0,
    recordsDeleted: 0,
    prospectsCreated: 0,
    error: null,
  };

  try {
    const changes = await readLeadHubChanges<TRecord>({
      settings,
      resource,
      updatedSince: state.updatedSince,
      fetchImpl,
      wait,
      onPage: async (records) => {
        const result = await syncPage(context, records);

        summary.recordsWritten += result.written;
        summary.prospectsCreated += result.prospectsCreated;
      },
    });

    summary.recordsRead = changes.recordsRead;
    summary.recordsDeleted = await deleteRemoved(
      context.client,
      resource,
      changes.deletedIds,
    );

    return {
      state: {
        updatedSince: changes.nextUpdatedSince ?? state.updatedSince,
        lastSyncedAt: now().toISOString(),
        lastError: null,
      },
      summary,
    };
  } catch (error) {
    summary.error = readErrorMessage(error);

    return { state: { ...state, lastError: summary.error }, summary };
  }
};

export const syncLeadHub = async ({
  client,
  settings,
  store,
  fetchImpl,
  wait,
  now = () => new Date(),
}: {
  client: OutreachClient;
  settings: LeadHubSettings | null;
  store: LeadHubStateStore;
  fetchImpl?: LeadHubFetch;
  wait?: (milliseconds: number) => Promise<void>;
  now?: () => Date;
}): Promise<LeadHubSyncSummary> => {
  if (settings === null) {
    return { skipped: 'no-token' };
  }

  const state = await store.read();
  const context: SyncContext = {
    client,
    memberIdByEmail: await fetchMemberIdByEmail(client),
  };
  const leads = await syncResource<LeadHubLead>({
    context,
    settings,
    resource: 'leads',
    state: state.leads,
    syncPage: syncLeadPage,
    fetchImpl,
    wait,
    now,
  });

  await store.write({ ...state, leads: leads.state });

  const calls = await syncResource<LeadHubCall>({
    context,
    settings,
    resource: 'calls',
    state: state.calls,
    syncPage: syncCallPage,
    fetchImpl,
    wait,
    now,
  });

  await store.write({ leads: leads.state, calls: calls.state });

  return { leads: leads.summary, calls: calls.summary };
};
