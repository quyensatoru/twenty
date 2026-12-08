import { type ApiClient } from '../../types/api-client';

type PlainRecord = Record<string, unknown>;

const isPlainRecord = (value: unknown): value is PlainRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Twenty answers a NULL text field with '' in query nodes and mutation results
// alike. Only a record's own fields change: composite parts (FULL_NAME) and
// JSON values keep their empty strings.
export const normalizeEmptyText = <TRecord>(record: TRecord): TRecord => {
  if (!isPlainRecord(record)) {
    return record;
  }

  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [
      key,
      value === '' ? null : value,
    ]),
  ) as TRecord;
};

const normalizeEdge = (edge: unknown): unknown =>
  isPlainRecord(edge) && isPlainRecord(edge.node)
    ? { ...edge, node: normalizeEmptyText(edge.node) }
    : edge;

// A top-level entry is a connection, one record, or a list of records.
const normalizeEntry = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(normalizeEmptyText);
  }

  if (!isPlainRecord(value)) {
    return value;
  }

  if (Array.isArray(value.edges)) {
    return { ...value, edges: value.edges.map(normalizeEdge) };
  }

  return normalizeEmptyText(value);
};

export const normalizeApiResult = (result: unknown): unknown =>
  isPlainRecord(result)
    ? Object.fromEntries(
        Object.entries(result).map(([name, value]) => [
          name,
          normalizeEntry(value),
        ]),
      )
    : result;

export const normalizeApiClient = (client: ApiClient): ApiClient => ({
  query: async (request) => normalizeApiResult(await client.query(request)),
  mutation: async (request) =>
    normalizeApiResult(await client.mutation(request)),
});
