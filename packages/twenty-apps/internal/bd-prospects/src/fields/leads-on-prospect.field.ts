import { defineField, FieldType, RelationType } from 'twenty-sdk/define';

import {
  LEADS_ON_PROSPECT_FIELD_UID,
  LEAD_OBJECT_UID,
  PROSPECT_OBJECT_UID,
  PROSPECT_ON_LEAD_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: LEADS_ON_PROSPECT_FIELD_UID,
  objectUniversalIdentifier: PROSPECT_OBJECT_UID,
  type: FieldType.RELATION,
  name: 'leads',
  label: 'Leads',
  icon: 'IconTargetArrow',
  relationTargetObjectMetadataUniversalIdentifier: LEAD_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier: PROSPECT_ON_LEAD_FIELD_UID,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
