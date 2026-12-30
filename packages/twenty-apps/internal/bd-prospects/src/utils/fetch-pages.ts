import { type Connection } from './api-types';
import { type RecordFilter, type RecordOrder } from './contact-list-query';
import { type OutreachClient } from './outreach-client';

const MAX_PAGE_SIZE = 200;

export type RecordPage<TRow> = { rows: TRow[]; totalCount: number };

// Reads up to `limit` rows, in as many requests as the server's page size
// takes.
export const fetchPages = async <TRow>(
  client: OutreachClient,
  {
    plural,
    selection,
    filters,
    orderBy,
    limit,
  }: {
    plural: string;
    selection: Record<string, unknown>;
    filters: RecordFilter[];
    orderBy: RecordOrder;
    limit: number;
  },
): Promise<RecordPage<TRow>> => {
  const rows: TRow[] = [];
  let totalCount = 0;
  let after: string | undefined;

  do {
    const result = await client.query<
      Record<string, Connection<TRow> & { totalCount: number }>
    >({
      [plural]: {
        __args: {
          ...(filters.length > 0 ? { filter: { and: filters } } : {}),
          first: Math.min(limit - rows.length, MAX_PAGE_SIZE),
          ...(after === undefined ? {} : { after }),
          orderBy,
        },
        edges: { node: selection },
        pageInfo: { hasNextPage: true, endCursor: true },
        totalCount: true,
      },
    });
    const page = result[plural];

    rows.push(...page.edges.map(({ node }) => node));
    totalCount = page.totalCount;
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : undefined;
  } while (after !== undefined && rows.length < limit);

  return { rows, totalCount };
};

export const countRecords = async (
  client: OutreachClient,
  plural: string,
  filters: RecordFilter[],
): Promise<number> => {
  const result = await client.query<Record<string, { totalCount: number }>>({
    [plural]: {
      __args: {
        ...(filters.length > 0 ? { filter: { and: filters } } : {}),
        first: 1,
      },
      totalCount: true,
    },
  });

  return result[plural].totalCount;
};
