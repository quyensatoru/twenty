import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';

export const fetchRecordById = async <TRow>({
  client,
  queryName,
  id,
  selection,
}: {
  client: ApiClient;
  queryName: string;
  id: string;
  selection: Record<string, unknown>;
}): Promise<TRow | null> => {
  const result = (await client.query({
    [queryName]: {
      __args: { filter: { id: { eq: id } }, first: 1 },
      edges: { node: selection },
    },
  })) as Record<string, Connection<TRow> | undefined>;

  return result[queryName]?.edges?.[0]?.node ?? null;
};
