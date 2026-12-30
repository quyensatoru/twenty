import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PARTNER_HAS_BOUNCED_FIELD_UID,
  PARTNER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PARTNER_HAS_BOUNCED_FIELD_UID,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: FieldType.BOOLEAN,
  name: 'hasBounced',
  label: 'Email bounced',
  icon: 'IconMailOff',
  defaultValue: false,
});
