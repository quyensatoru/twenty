import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PARTNER_ANSWERED_AT_FIELD_UID,
  PARTNER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PARTNER_ANSWERED_AT_FIELD_UID,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: FieldType.DATE_TIME,
  name: 'answeredAt',
  label: 'Answered at',
  description:
    'Last time BD answered outside Gmail (LinkedIn, call) or marked the reply as answered.',
  icon: 'IconCheck',
  isNullable: true,
});
