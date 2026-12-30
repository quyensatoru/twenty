import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
} from 'twenty-sdk/define';

import {
  LEADS_ON_PROSPECT_FIELD_UID,
  LEAD_OBJECT_UID,
  PROSPECT_OBJECT_UID,
  PROSPECT_ON_LEAD_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PROSPECT_ON_LEAD_FIELD_UID,
  objectUniversalIdentifier: LEAD_OBJECT_UID,
  type: FieldType.RELATION,
  name: 'prospect',
  label: 'Merchant',
  icon: 'IconBuildingStore',
  relationTargetObjectMetadataUniversalIdentifier: PROSPECT_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier: LEADS_ON_PROSPECT_FIELD_UID,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'prospectId',
  },
});
