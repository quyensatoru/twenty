import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PROSPECT_HAS_REPLIED_FIELD_UID,
  PROSPECT_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PROSPECT_HAS_REPLIED_FIELD_UID,
  objectUniversalIdentifier: PROSPECT_OBJECT_UID,
  type: FieldType.BOOLEAN,
  name: 'hasReplied',
  label: 'Replied',
  icon: 'IconMessageReply',
  defaultValue: false,
});
