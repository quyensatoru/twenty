export type MarkReadInput =
  | { ok: true; ids: string[]; all: boolean }
  | { ok: false; error: string };

const MISSING_TARGET_ERROR =
  'Send ids (a list of notification ids) or all: true.';

// `all` wins over `ids`, so a client that sends both cannot mark fewer rows
// than it asked for.
export const parseMarkReadInput = (body: unknown): MarkReadInput => {
  const { ids, all } = (body ?? {}) as { ids?: unknown; all?: unknown };

  if (all === true) {
    return { ok: true, ids: [], all: true };
  }

  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    !ids.every((id) => typeof id === 'string' && id.length > 0)
  ) {
    return { ok: false, error: MISSING_TARGET_ERROR };
  }

  return { ok: true, ids: ids as string[], all: false };
};
