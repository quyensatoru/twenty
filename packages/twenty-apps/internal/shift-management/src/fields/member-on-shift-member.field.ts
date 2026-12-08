import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
} from 'twenty-sdk/define';

import {
  MEMBER_ON_SHIFT_MEMBER_FIELD_UID,
  SHIFT_MEMBER_OBJECT_UID,
  SHIFT_MEMBERSHIPS_ON_WORKSPACE_MEMBER_FIELD_UID,
  WORKSPACE_MEMBER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: MEMBER_ON_SHIFT_MEMBER_FIELD_UID,
  objectUniversalIdentifier: SHIFT_MEMBER_OBJECT_UID,
  type: FieldType.RELATION,
  name: 'member',
  label: 'Member',
  description: 'Workspace member this CS Shift role belongs to',
  icon: 'IconUser',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: WORKSPACE_MEMBER_OBJECT_UID,
  relationTargetFieldMetadataUniversalIdentifier:
    SHIFT_MEMBERSHIPS_ON_WORKSPACE_MEMBER_FIELD_UID,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'memberId',
  },
});
