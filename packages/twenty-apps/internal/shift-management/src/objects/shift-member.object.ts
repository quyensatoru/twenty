import { defineObject, FieldType } from 'twenty-sdk/define';

import { SHIFT_MEMBER_ROLE_OPTIONS } from '../constants/shift-member-role-options';
import {
  SHIFT_MEMBER_CRISP_NAME_FIELD_UID,
  SHIFT_MEMBER_IS_ACTIVE_FIELD_UID,
  SHIFT_MEMBER_LEFT_AT_FIELD_UID,
  SHIFT_MEMBER_MATTERMOST_USER_ID_FIELD_UID,
  SHIFT_MEMBER_NAME_FIELD_UID,
  SHIFT_MEMBER_OBJECT_UID,
  SHIFT_MEMBER_ROLE_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineObject({
  universalIdentifier: SHIFT_MEMBER_OBJECT_UID,
  nameSingular: 'shiftMember',
  namePlural: 'shiftMembers',
  labelSingular: 'Shift Member',
  labelPlural: 'Shift Members',
  description: 'CS Shift role and chat identities of one workspace member',
  icon: 'IconUsers',
  isSearchable: false,
  labelIdentifierFieldMetadataUniversalIdentifier: SHIFT_MEMBER_NAME_FIELD_UID,
  fields: [
    {
      universalIdentifier: SHIFT_MEMBER_NAME_FIELD_UID,
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      description:
        'Workspace member name, refreshed whenever the member is saved',
      icon: 'IconAbc',
      isNullable: false,
      defaultValue: "''",
    },
    {
      universalIdentifier: SHIFT_MEMBER_ROLE_FIELD_UID,
      type: FieldType.SELECT,
      name: 'memberRole',
      label: 'Role',
      description:
        'ADMIN and MANAGER manage the rota; CS registers and works shifts',
      icon: 'IconLock',
      isNullable: false,
      defaultValue: "'CS'",
      options: [...SHIFT_MEMBER_ROLE_OPTIONS],
    },
    {
      universalIdentifier: SHIFT_MEMBER_CRISP_NAME_FIELD_UID,
      type: FieldType.TEXT,
      name: 'crispName',
      label: 'Chatwoot name',
      description: 'Operator name in Chatwoot, used to attribute replies',
      icon: 'IconMessage',
      isNullable: true,
    },
    {
      universalIdentifier: SHIFT_MEMBER_MATTERMOST_USER_ID_FIELD_UID,
      type: FieldType.TEXT,
      name: 'mattermostUserId',
      label: 'Mattermost user id',
      description: 'Mattermost user id, used to match chat commands',
      icon: 'IconAt',
      isNullable: true,
    },
    {
      universalIdentifier: SHIFT_MEMBER_IS_ACTIVE_FIELD_UID,
      type: FieldType.BOOLEAN,
      name: 'isActive',
      label: 'Active',
      description: 'Inactive members are skipped by the rota and notifications',
      icon: 'IconToggleRight',
      isNullable: false,
      defaultValue: true,
    },
    {
      universalIdentifier: SHIFT_MEMBER_LEFT_AT_FIELD_UID,
      type: FieldType.DATE_TIME,
      name: 'leftAt',
      label: 'Left at',
      description: 'When the member left the CS team',
      icon: 'IconDoorExit',
      isNullable: true,
    },
  ],
});
