import { defineField, FieldType } from 'twenty-sdk/define';

import {
  UPSELL_DEAL_CONVERTED_AT_FIELD_UID,
  UPSELL_DEAL_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: UPSELL_DEAL_CONVERTED_AT_FIELD_UID,
  objectUniversalIdentifier: UPSELL_DEAL_OBJECT_UID,
  type: FieldType.DATE_TIME,
  name: 'convertedAt',
  label: 'Converted on',
  description: 'Filled when the deal reaches Converted; BD can correct it',
  icon: 'IconCalendarCheck',
  isNullable: true,
});
