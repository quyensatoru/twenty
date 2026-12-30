import {
  LEAD_HUB_API_TOKEN_VARIABLE,
  LEAD_HUB_API_URL_VARIABLE,
} from '../constants/application-variable-names';
import { delay } from './rate-limiter';

export const DEFAULT_LEAD_HUB_API_URL =
  'https://leads.insight-snap.app/api/data/v1';

const PAGE_LIMIT = 200;
const RATE_LIMIT_WAIT_MS = 60_000;
const SERVER_ERROR_WAIT_MS = 5_000;

export type LeadHubResource = 'calls' | 'leads';

export type LeadHubCall = {
  call_id: string;
  title: string | null;
  status: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  started_at: string | null;
  duration_sec: number | null;
  host_email: string | null;
  guest_name: string | null;
  guest_email: string | null;
  shop: string | null;
  app: string | null;
  source: string | null;
  one_line: string | null;
  follow_up_plan: string[] | null;
  url: string | null;
  updated_at: string;
};

export type LeadHubLead = {
  id: string;
  shop: string | null;
  shop_name: string | null;
  app: string | null;
  holder_email: string | null;
  status: string;
  close_reason: string | null;
  claimed_at: string | null;
  reached_at: string | null;
  last_contact_at: string | null;
  replied_at: string | null;
  reach_later_until: string | null;
  installed_at: string | null;
  paid_at: string | null;
  closed_at: string | null;
  updated_at: string;
};

export type LeadHubPage<TRecord> = {
  records: TRecord[];
  nextCursor: string | null;
  deletedIds: string[];
  nextUpdatedSince: string | null;
};

export type LeadHubSettings = { apiUrl: string; token: string };

export type LeadHubFetch = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<{ status: number; json: () => Promise<unknown> }>;

export const readLeadHubSettings = (
  env: Record<string, string | undefined> = process.env,
): LeadHubSettings | null => {
  const token = (env[LEAD_HUB_API_TOKEN_VARIABLE] ?? '').trim();
  const apiUrl = (env[LEAD_HUB_API_URL_VARIABLE] ?? '').trim();

  return token === ''
    ? null
    : {
        apiUrl: (apiUrl === '' ? DEFAULT_LEAD_HUB_API_URL : apiUrl).replace(
          /\/+$/,
          '',
        ),
        token,
      };
};

export const buildLeadHubUrl = (
  settings: LeadHubSettings,
  resource: LeadHubResource,
  {
    updatedSince,
    cursor,
  }: { updatedSince: string | null; cursor: string | null },
): string => {
  const params = new URLSearchParams({ limit: String(PAGE_LIMIT) });

  if (updatedSince !== null) {
    params.set('updated_since', updatedSince);
  }

  if (cursor !== null) {
    params.set('cursor', cursor);
  }

  return `${settings.apiUrl}/${resource}?${params.toString()}`;
};

const readErrorText = (body: unknown): string => {
  const error = (body as { error?: unknown } | null)?.error;

  return typeof error === 'string' ? error : 'no error message';
};

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

export const fetchLeadHubPage = async <TRecord>({
  settings,
  resource,
  updatedSince,
  cursor,
  fetchImpl = fetch,
  wait = delay,
}: {
  settings: LeadHubSettings;
  resource: LeadHubResource;
  updatedSince: string | null;
  cursor: string | null;
  fetchImpl?: LeadHubFetch;
  wait?: (milliseconds: number) => Promise<void>;
}): Promise<LeadHubPage<TRecord>> => {
  const url = buildLeadHubUrl(settings, resource, { updatedSince, cursor });
  let hasRetried = false;

  for (;;) {
    const response = await fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${settings.token}`,
        Accept: 'application/json',
      },
    });
    const body = await response.json().catch(() => null);
    const isRetryable = response.status === 429 || response.status >= 500;

    if (response.status === 200) {
      const page = body as Record<string, unknown>;

      return {
        records: Array.isArray(page[resource])
          ? (page[resource] as TRecord[])
          : [],
        nextCursor:
          typeof page.next_cursor === 'string' ? page.next_cursor : null,
        deletedIds: asStringArray(page.deleted_ids),
        nextUpdatedSince:
          typeof page.next_updated_since === 'string'
            ? page.next_updated_since
            : null,
      };
    }

    if (isRetryable && !hasRetried) {
      hasRetried = true;
      await wait(
        response.status === 429 ? RATE_LIMIT_WAIT_MS : SERVER_ERROR_WAIT_MS,
      );

      continue;
    }

    throw new Error(
      `Lead Hub ${resource} answered ${response.status}: ${readErrorText(body)}`,
    );
  }
};

// Follows next_cursor to the end. The first page alone carries deleted_ids and
// the next updated_since, per the Lead Hub sync contract.
export const readLeadHubChanges = async <TRecord>({
  settings,
  resource,
  updatedSince,
  onPage,
  fetchImpl,
  wait,
}: {
  settings: LeadHubSettings;
  resource: LeadHubResource;
  updatedSince: string | null;
  onPage: (records: TRecord[]) => Promise<void>;
  fetchImpl?: LeadHubFetch;
  wait?: (milliseconds: number) => Promise<void>;
}): Promise<{
  recordsRead: number;
  deletedIds: string[];
  nextUpdatedSince: string | null;
}> => {
  let cursor: string | null = null;
  let recordsRead = 0;
  let firstPage: LeadHubPage<TRecord> | null = null;

  do {
    const page: LeadHubPage<TRecord> = await fetchLeadHubPage<TRecord>({
      settings,
      resource,
      updatedSince,
      cursor,
      fetchImpl,
      wait,
    });

    firstPage ??= page;
    recordsRead += page.records.length;

    if (page.records.length > 0) {
      await onPage(page.records);
    }

    cursor = page.nextCursor;
  } while (cursor !== null);

  return {
    recordsRead,
    deletedIds: updatedSince === null ? [] : firstPage.deletedIds,
    nextUpdatedSince: firstPage.nextUpdatedSince,
  };
};
