import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PROSPECT_EMAILS_SENT_FIELD_UID,
  PROSPECT_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PROSPECT_EMAILS_SENT_FIELD_UID,
  objectUniversalIdentifier: PROSPECT_OBJECT_UID,
  type: FieldType.NUMBER,
  name: 'emailsSent',
  label: 'Emails sent',
  icon: 'IconMail',
  defaultValue: 0,
});
