import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  CALL_OBJECT_UID,
  OWNED_CALLS_ON_MEMBER_FIELD_UID,
  OWNER_ON_CALL_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: OWNED_CALLS_ON_MEMBER_FIELD_UID,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'ownedCalls',
  label: 'Owned calls',
  icon: 'IconPhone',
  relationTargetObjectMetadataUniversalIdentifier: CALL_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier: OWNER_ON_CALL_FIELD_UID,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
