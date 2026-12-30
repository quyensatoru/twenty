import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PARTNER_LAST_REPLIED_AT_FIELD_UID,
  PARTNER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PARTNER_LAST_REPLIED_AT_FIELD_UID,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: FieldType.DATE_TIME,
  name: 'lastRepliedAt',
  label: 'Last reply',
  icon: 'IconMessageReply',
  isNullable: true,
});
