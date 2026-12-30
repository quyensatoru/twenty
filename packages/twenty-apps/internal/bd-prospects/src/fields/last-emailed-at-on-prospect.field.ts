import { defineField, FieldType } from 'twenty-sdk/define';

import {
  PROSPECT_LAST_EMAILED_AT_FIELD_UID,
  PROSPECT_OBJECT_UID,
} from '../constants/universal-identifiers';

export default defineField({
  universalIdentifier: PROSPECT_LAST_EMAILED_AT_FIELD_UID,
  objectUniversalIdentifier: PROSPECT_OBJECT_UID,
  type: FieldType.DATE_TIME,
  name: 'lastEmailedAt',
  label: 'Last emailed',
  icon: 'IconMailForward',
  isNullable: true,
});
