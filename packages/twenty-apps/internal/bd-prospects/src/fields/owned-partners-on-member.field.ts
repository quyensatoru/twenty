import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  OWNED_PARTNERS_ON_MEMBER_FIELD_UID,
  OWNER_ON_PARTNER_FIELD_UID,
  PARTNER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: OWNED_PARTNERS_ON_MEMBER_FIELD_UID,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'ownedPartners',
  label: 'Owned partners',
  icon: 'IconHeartHandshake',
  relationTargetObjectMetadataUniversalIdentifier: PARTNER_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier: OWNER_ON_PARTNER_FIELD_UID,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
