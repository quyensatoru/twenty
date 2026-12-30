import { defineObject, FieldType } from 'twenty-sdk/define';

import {
  CALL_DEFAULT_STATUS,
  CALL_STATUS_OPTIONS,
} from '../constants/call-options';
import {
  CALL_HELD_AT_FIELD_UID,
  CALL_NAME_FIELD_UID,
  CALL_NEXT_STEP_FIELD_UID,
  CALL_OBJECT_UID,
  CALL_STATUS_FIELD_UID,
  CALL_SUMMARY_FIELD_UID,
} from '../constants/universal-identifiers';

// Linked to the prospect, not the deal: a path to `app` would hide every call
// without a deal from narrow roles (README, data model, decision 1).
export default defineObject({
  universalIdentifier: CALL_OBJECT_UID,
  nameSingular: 'bdCall',
  namePlural: 'bdCalls',
  labelSingular: 'Call',
  labelPlural: 'Calls',
  description: 'A call or meeting BD had with a merchant or a partner',
  icon: 'IconPhone',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: CALL_NAME_FIELD_UID,
  fields: [
    {
      universalIdentifier: CALL_NAME_FIELD_UID,
      type: FieldType.TEXT,
      name: 'name',
      label: 'Title',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: CALL_STATUS_FIELD_UID,
      type: FieldType.SELECT,
      name: 'status',
      label: 'Status',
      icon: 'IconProgress',
      defaultValue: `'${CALL_DEFAULT_STATUS}'`,
      options: [...CALL_STATUS_OPTIONS],
    },
    {
      universalIdentifier: CALL_HELD_AT_FIELD_UID,
      type: FieldType.DATE_TIME,
      name: 'heldAt',
      label: 'Date',
      icon: 'IconCalendarEvent',
      isNullable: true,
    },
    {
      universalIdentifier: CALL_SUMMARY_FIELD_UID,
      type: FieldType.TEXT,
      name: 'summary',
      label: 'Summary',
      icon: 'IconFileText',
    },
    {
      universalIdentifier: CALL_NEXT_STEP_FIELD_UID,
      type: FieldType.TEXT,
      name: 'nextStep',
      label: 'Next step',
      icon: 'IconArrowRight',
    },
  ],
});
