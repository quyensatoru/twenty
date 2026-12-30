import { defineField, FieldType, RelationType } from 'twenty-sdk/define';

import {
  OUTREACHES_ON_PARTNER_FIELD_UID,
  OUTREACH_OBJECT_UID,
  PARTNER_OBJECT_UID,
  PARTNER_ON_OUTREACH_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: OUTREACHES_ON_PARTNER_FIELD_UID,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: FieldType.RELATION,
  name: 'outreaches',
  label: 'Outreach log',
  icon: 'IconMailForward',
  relationTargetObjectMetadataUniversalIdentifier: OUTREACH_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier: PARTNER_ON_OUTREACH_FIELD_UID,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
