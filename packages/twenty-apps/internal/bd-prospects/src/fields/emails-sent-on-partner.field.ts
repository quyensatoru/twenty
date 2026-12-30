import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PARTNER_EMAILS_SENT_FIELD_UID,
  PARTNER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PARTNER_EMAILS_SENT_FIELD_UID,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: FieldType.NUMBER,
  name: 'emailsSent',
  label: 'Emails sent',
  icon: 'IconMail',
  defaultValue: 0,
});
