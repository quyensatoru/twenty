import { RestApiClient } from 'twenty-client-sdk/rest';

import {
  buildRestFilter,
  buildRestOrderBy,
} from '../../utils/build-rest-filter.util';

export type CrispObjectName = 'crispMessages' | 'crispConversations';

export type CrispPageRequest = {
  objectName: CrispObjectName;
  filter?: Record<string, unknown>;
  // Include a unique column (id) last so paging by cursor never skips a row.
  orderBy: Record<string, string>[];
  limit: number;
  startingAfter?: string | null;
};

export type CrispPage<TRow> = {
  rows: TRow[];
  hasNextPage: boolean;
  endCursor: string | null;
};

type RestListResponse = {
  data?: Record<string, Record<string, unknown>[] | undefined>;
  pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
};

// crispMessage and crispConversation belong to customer-support. The server
// builds this app's GraphQL client only from its own objects and relations, so
// they are read over REST, as the app itself (its role grants the read).
export const requestCrispPage = async ({
  objectName,
  filter,
  orderBy,
  limit,
  startingAfter,
}: CrispPageRequest): Promise<CrispPage<Record<string, unknown>>> => {
  const response = await new RestApiClient({
    runAs: 'application',
  }).get<RestListResponse>(`/rest/${objectName}`, {
    query: {
      filter: filter === undefined ? undefined : buildRestFilter(filter),
      order_by: buildRestOrderBy(orderBy),
      limit,
      depth: 0,
      starting_after: startingAfter ?? undefined,
    },
  });
  const endCursor = response.pageInfo?.endCursor;

  return {
    rows: response.data?.[objectName] ?? [],
    hasNextPage: response.pageInfo?.hasNextPage === true,
    endCursor: typeof endCursor === 'string' ? endCursor : null,
  };
};
