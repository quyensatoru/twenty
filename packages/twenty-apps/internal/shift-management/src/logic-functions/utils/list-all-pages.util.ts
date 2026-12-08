import {
  QUERY_PAGE_LIMIT,
  QUERY_PAGE_SIZE,
} from '../../constants/query-limits';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';

type PagedConnection<TNode> = Connection<TNode> & {
  pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
};

// Every row of a query, page by page. Past the page limit it throws rather
// than hand back a partial list: a month computed from half its rows would
// look correct and be wrong.
export const listAllPages = async <TRow>({
  client,
  queryName,
  filter,
  orderBy,
  selection,
}: {
  client: ApiClient;
  queryName: string;
  filter: Record<string, unknown>;
  // Include a unique column (id) last so paging by cursor never skips a row.
  orderBy: Record<string, string>[];
  selection: Record<string, unknown>;
}): Promise<TRow[]> => {
  const rows: TRow[] = [];
  let after: string | null = null;

  for (let page = 0; page < QUERY_PAGE_LIMIT; page += 1) {
    const result = (await client.query({
      [queryName]: {
        __args: {
          filter,
          orderBy,
          first: QUERY_PAGE_SIZE,
          ...(after === null ? {} : { after }),
        },
        edges: { node: selection },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    })) as Record<string, PagedConnection<TRow> | undefined>;
    const connection = result[queryName];

    rows.push(...(connection?.edges ?? []).map((edge) => edge.node));

    if (
      connection?.pageInfo?.hasNextPage !== true ||
      typeof connection.pageInfo.endCursor !== 'string'
    ) {
      return rows;
    }

    after = connection.pageInfo.endCursor;
  }

  throw new Error(`Too many ${queryName} records to read in one run.`);
};
