import { defineObject, FieldType } from 'twenty-sdk/define';

import {
  CALL_DEFAULT_STATUS,
  CALL_STATUS_OPTIONS,
} from '../constants/call-options';
import {
  CALL_DURATION_SEC_FIELD_UID,
  CALL_GUEST_EMAIL_FIELD_UID,
  CALL_GUEST_NAME_FIELD_UID,
  CALL_HELD_AT_FIELD_UID,
  CALL_LEAD_HUB_ID_FIELD_UID,
  CALL_LEAD_HUB_SOURCE_FIELD_UID,
  CALL_LEAD_HUB_URL_FIELD_UID,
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
    {
      universalIdentifier: CALL_GUEST_NAME_FIELD_UID,
      type: FieldType.TEXT,
      name: 'guestName',
      label: 'Guest name',
      icon: 'IconUser',
    },
    {
      universalIdentifier: CALL_GUEST_EMAIL_FIELD_UID,
      type: FieldType.TEXT,
      name: 'guestEmail',
      label: 'Guest email',
      icon: 'IconMail',
    },
    {
      universalIdentifier: CALL_DURATION_SEC_FIELD_UID,
      type: FieldType.NUMBER,
      name: 'durationSec',
      label: 'Duration (seconds)',
      icon: 'IconClock',
      isNullable: true,
    },
    // Null on a call BD logged by hand; set by sync-lead-hub otherwise.
    {
      universalIdentifier: CALL_LEAD_HUB_ID_FIELD_UID,
      type: FieldType.TEXT,
      name: 'leadHubId',
      label: 'Lead Hub id',
      icon: 'IconHash',
      isNullable: true,
    },
    {
      universalIdentifier: CALL_LEAD_HUB_SOURCE_FIELD_UID,
      type: FieldType.TEXT,
      name: 'leadHubSource',
      label: 'Lead Hub source',
      icon: 'IconPlug',
      isNullable: true,
    },
    {
      universalIdentifier: CALL_LEAD_HUB_URL_FIELD_UID,
      type: FieldType.LINKS,
      name: 'leadHubUrl',
      label: 'Lead Hub link',
      icon: 'IconLink',
      isNullable: true,
    },
  ],
});
