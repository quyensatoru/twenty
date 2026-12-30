import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PARTNER_HAS_REPLIED_FIELD_UID,
  PARTNER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PARTNER_HAS_REPLIED_FIELD_UID,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: FieldType.BOOLEAN,
  name: 'hasReplied',
  label: 'Replied',
  icon: 'IconMessageReply',
  defaultValue: false,
});
