// The generated core client only types the objects that existed when its
// schema was last generated, so a query on a newly added object does not
// compile until `twenty dev` regenerates it. Every call site casts its result,
// so the routes only need this much of the client.
export type ApiClient = {
  query(request: Record<string, unknown>): Promise<unknown>;
  mutation(request: Record<string, unknown>): Promise<unknown>;
};
