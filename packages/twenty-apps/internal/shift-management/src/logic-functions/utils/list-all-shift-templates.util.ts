import { TEMPLATE_QUERY_LIMIT } from '../../constants/query-limits';
import { SHIFT_TEMPLATE_SELECTION } from '../../constants/record-selections';
import { type ApiClient } from '../../types/api-client';
import { type Connection } from '../../types/connection';
import { type ShiftTemplateRow } from '../../types/shift-template-row';

// Active and inactive: Settings lists both, and the seed must see a template
// someone switched off before deciding its code is missing. The member lists
// come back as arrays, never null.
export const listAllShiftTemplates = async (
  client: ApiClient,
): Promise<ShiftTemplateRow[]> => {
  const { shiftTemplates } = (await client.query({
    shiftTemplates: {
      __args: {
        orderBy: [{ code: 'AscNullsLast' }],
        first: TEMPLATE_QUERY_LIMIT,
      },
      edges: { node: SHIFT_TEMPLATE_SELECTION },
    },
  })) as { shiftTemplates: Connection<ShiftTemplateRow> };

  return (shiftTemplates?.edges ?? []).map(({ node }) => ({
    ...node,
    fixedMemberIds: node.fixedMemberIds ?? [],
    allowedMemberIds: node.allowedMemberIds ?? [],
  }));
};
