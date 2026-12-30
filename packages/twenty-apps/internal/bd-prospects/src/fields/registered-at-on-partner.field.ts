import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PARTNER_REGISTERED_AT_FIELD_UID,
  PARTNER_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PARTNER_REGISTERED_AT_FIELD_UID,
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: FieldType.DATE_TIME,
  name: 'registeredAt',
  label: 'Joined on',
  description: 'Filled when Joined the program is ticked; BD can correct it',
  icon: 'IconCalendarCheck',
  isNullable: true,
});
