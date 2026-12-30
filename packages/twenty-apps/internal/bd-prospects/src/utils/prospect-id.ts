import { computeUuidV5 } from './compute-uuid-v5';
import { normalizeDomain } from './normalize-domain';

// RFC 4122 v5 over the normalised domain: the id of a prospect is computable
// from the domain alone, by any writer, without a lookup. Two jobs racing on
// the same shop collide on the primary key instead of creating two rows, and a
// CSV imported before the merchant sync lands ends up on the same record.
// Changing this namespace orphans every existing prospect.
export const PROSPECT_ID_NAMESPACE = '31db4406-e2c9-47c4-9565-a5be7c012bce';

export const computeProspectId = (domain: string): string | null => {
  const normalizedDomain = normalizeDomain(domain);

  return normalizedDomain === null
    ? null
    : computeUuidV5(PROSPECT_ID_NAMESPACE, normalizedDomain);
};
