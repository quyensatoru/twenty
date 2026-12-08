import { defineField, FieldType, RelationType } from 'twenty-sdk/define';

import {
  MEMBER_ON_SHIFT_MEMBER_FIELD_UID,
  SHIFT_MEMBER_OBJECT_UID,
  SHIFT_MEMBERSHIPS_ON_WORKSPACE_MEMBER_FIELD_UID,
  WORKSPACE_MEMBER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: SHIFT_MEMBERSHIPS_ON_WORKSPACE_MEMBER_FIELD_UID,
  objectUniversalIdentifier: WORKSPACE_MEMBER_OBJECT_UID,
  type: FieldType.RELATION,
  name: 'shiftMemberships',
  label: 'Shift memberships',
  description: 'CS Shift roles of the workspace member',
  icon: 'IconUsers',
  isUIEditable: false,
  relationTargetObjectMetadataUniversalIdentifier: SHIFT_MEMBER_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier:
    MEMBER_ON_SHIFT_MEMBER_FIELD_UID,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
