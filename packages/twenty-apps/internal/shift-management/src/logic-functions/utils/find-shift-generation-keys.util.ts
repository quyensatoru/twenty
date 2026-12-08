import { GENERATION_KEY_LOOKUP_BATCH_SIZE } from '../../constants/query-limits';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { chunkItems } from '../../utils/chunk-items.util';

const KEY_QUERY_LIMIT = 200;

type KeyFilter = { eq: string } | { like: string } | { in: string[] };

// GraphQL hides soft-deleted rows unless the filter names deletedAt, but the
// unique index on generationKey still holds their keys: ask both ways.
const queryKeys = async (
  client: ApiClient,
  keyFilter: KeyFilter,
  isDeleted: boolean,
): Promise<{ id: string; generationKey: string | null }[]> => {
  const { shifts } = (await client.query({
    shifts: {
      __args: {
        filter: isDeleted
          ? {
              and: [
                { generationKey: keyFilter },
                { deletedAt: { is: 'NOT_NULL' } },
              ],
            }
          : { generationKey: keyFilter },
        first: KEY_QUERY_LIMIT,
      },
      edges: { node: { id: true, generationKey: true } },
    },
  })) as { shifts: Connection<{ id: string; generationKey: string | null }> };

  return (shifts?.edges ?? []).map((edge) => edge.node);
};

// Whether any row, live or soft-deleted, holds the key.
export const isGenerationKeyTaken = async (
  client: ApiClient,
  generationKey: string,
): Promise<boolean> =>
  (await queryKeys(client, { eq: generationKey }, false)).length > 0 ||
  (await queryKeys(client, { eq: generationKey }, true)).length > 0;

// The keys among `generationKeys` that a row, live or soft-deleted, holds.
export const listHeldGenerationKeys = async (
  client: ApiClient,
  generationKeys: string[],
): Promise<Set<string>> => {
  const heldKeys = new Set<string>();

  for (const keys of chunkItems(
    generationKeys,
    GENERATION_KEY_LOOKUP_BATCH_SIZE,
  )) {
    const [live, deleted] = await Promise.all([
      queryKeys(client, { in: keys }, false),
      queryKeys(client, { in: keys }, true),
    ]);

    for (const { generationKey } of [...live, ...deleted]) {
      if (generationKey !== null) {
        heldKeys.add(generationKey);
      }
    }
  }

  return heldKeys;
};

// Whether only a soft-deleted row holds the key.
export const isGenerationKeyDeleted = async (
  client: ApiClient,
  generationKey: string,
): Promise<boolean> =>
  (await queryKeys(client, { eq: generationKey }, true)).length > 0;

// Every key, live or soft-deleted, that starts with `prefix`.
export const listGenerationKeys = async (
  client: ApiClient,
  prefix: string,
): Promise<string[]> => {
  const [live, deleted] = await Promise.all([
    queryKeys(client, { like: `${prefix}%` }, false),
    queryKeys(client, { like: `${prefix}%` }, true),
  ]);

  return [...live, ...deleted].flatMap((row) =>
    row.generationKey === null ? [] : [row.generationKey],
  );
};
