import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
} from 'twenty-sdk/define';

import {
  CALLS_ON_PARTNER_FIELD_UID,
  CALL_OBJECT_UID,
  PARTNER_OBJECT_UID,
  PARTNER_ON_CALL_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PARTNER_ON_CALL_FIELD_UID,
  objectUniversalIdentifier: CALL_OBJECT_UID,
  type: FieldType.RELATION,
  name: 'partner',
  label: 'Partner',
  icon: 'IconHeartHandshake',
  relationTargetObjectMetadataUniversalIdentifier: PARTNER_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier: CALLS_ON_PARTNER_FIELD_UID,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'partnerId',
  },
});
