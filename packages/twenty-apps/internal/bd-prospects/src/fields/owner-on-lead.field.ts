import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  LEAD_OBJECT_UID,
  OWNED_LEADS_ON_MEMBER_FIELD_UID,
  OWNER_ON_LEAD_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: OWNER_ON_LEAD_FIELD_UID,
  objectUniversalIdentifier: LEAD_OBJECT_UID,
  type: FieldType.RELATION,
  name: 'owner',
  label: 'Owner',
  icon: 'IconUser',
  relationTargetObjectMetadataUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier:
    OWNED_LEADS_ON_MEMBER_FIELD_UID,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'ownerId',
  },
});
