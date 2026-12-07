import { RestApiClient } from 'twenty-client-sdk/rest';

import { type DeveloperIssueStatusCategory } from '../../types/dashboard';

export type DeveloperIssueSummary = {
  id: string;
  title: string;
  issueKey: string | null;
  statusName: string | null;
  statusCategory: DeveloperIssueStatusCategory | null;
  appName: string | null;
  createdAt: string | null;
  createdByName: string | null;
};

type RestIssue = {
  id?: string;
  title?: string | null;
  issueKey?: string | null;
  statusId?: string | null;
  appId?: string | null;
  createdAt?: string | null;
  createdBy?: { name?: string | null } | null;
};

const MAX_LINKED_ISSUES = 50;

const buildIdFilter = (field: string, ids: string[]): string =>
  `${field}[in]:[${ids.map((id) => `"${id}"`).join(',')}]`;

const listRest = async <TRecord>(
  pluralName: string,
  filter: string,
  limit: number,
): Promise<TRecord[]> => {
  const response = await new RestApiClient({ runAs: 'application' }).get<{
    data?: Record<string, TRecord[] | undefined>;
  }>(`/rest/${pluralName}`, { query: { filter, limit, depth: 0 } });

  return response.data?.[pluralName] ?? [];
};

const readId = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

// Task Manager objects sit outside this app's generated client, so they are
// read over REST; a workspace without Task Manager just shows no issue.
export const loadMerchantDeveloperIssueIds = async (
  merchantIds: string[],
): Promise<string[]> => {
  if (merchantIds.length === 0) {
    return [];
  }

  try {
    const links = await listRest<{ issueId?: string | null }>(
      'issueMerchants',
      buildIdFilter('merchantId', merchantIds),
      MAX_LINKED_ISSUES,
    );

    return [...new Set(links.flatMap((link) => readId(link.issueId) ?? []))];
  } catch {
    return [];
  }
};

export const loadDeveloperIssues = async (
  issueIds: string[],
): Promise<Map<string, DeveloperIssueSummary>> => {
  const summaries = new Map<string, DeveloperIssueSummary>();

  if (issueIds.length === 0) {
    return summaries;
  }

  try {
    const issues = await listRest<RestIssue>('issues', buildIdFilter('id', issueIds), issueIds.length);
    const statusIds = [...new Set(issues.flatMap((issue) => readId(issue.statusId) ?? []))];
    const appIds = [...new Set(issues.flatMap((issue) => readId(issue.appId) ?? []))];
    const [statuses, apps] = await Promise.all([
      statusIds.length === 0
        ? []
        : listRest<{ id?: string; name?: string | null; category?: string | null }>(
            'issueStatuses',
            buildIdFilter('id', statusIds),
            statusIds.length,
          ),
      appIds.length === 0
        ? []
        : listRest<{ id?: string; name?: string | null }>('apps', buildIdFilter('id', appIds), appIds.length),
    ]);
    const statusById = new Map(statuses.map((status) => [status.id, status]));
    const appNameById = new Map(apps.map((app) => [app.id, app.name ?? null]));

    for (const issue of issues) {
      const id = readId(issue.id);

      if (id === null) {
        continue;
      }

      const status = issue.statusId ? statusById.get(issue.statusId) : undefined;
      const category = status?.category;

      summaries.set(id, {
        id,
        title: issue.title ?? '',
        issueKey: issue.issueKey ?? null,
        statusName: status?.name ?? null,
        statusCategory:
          category === 'UNSTARTED' || category === 'STARTED' || category === 'DONE'
            ? category
            : null,
        appName: issue.appId ? (appNameById.get(issue.appId) ?? null) : null,
        createdAt: issue.createdAt ?? null,
        createdByName: issue.createdBy?.name ?? null,
      });
    }
  } catch {
    // The client keeps the developer tasks it recorded itself.
  }

  return summaries;
};
