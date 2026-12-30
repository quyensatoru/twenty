import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
} from 'twenty-sdk/define';

import {
  OUTREACHES_ON_PARTNER_FIELD_UID,
  OUTREACH_OBJECT_UID,
  PARTNER_OBJECT_UID,
  PARTNER_ON_OUTREACH_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PARTNER_ON_OUTREACH_FIELD_UID,
  objectUniversalIdentifier: OUTREACH_OBJECT_UID,
  type: FieldType.RELATION,
  name: 'partner',
  label: 'Partner',
  icon: 'IconHeartHandshake',
  relationTargetObjectMetadataUniversalIdentifier: PARTNER_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier:
    OUTREACHES_ON_PARTNER_FIELD_UID,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'partnerId',
  },
});
