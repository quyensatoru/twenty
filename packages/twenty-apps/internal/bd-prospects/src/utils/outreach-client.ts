// The generated client only knows this app's objects after an install, so the
// result shape is passed at the call site (see api-types.ts).
export type OutreachClient = {
  query: <TResult>(request: Record<string, unknown>) => Promise<TResult>;
  mutation: (request: Record<string, unknown>) => Promise<unknown>;
};
