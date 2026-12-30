import { defineObject, FieldType } from 'twenty-sdk/define';

import {
  OUTREACH_CHANNEL_OPTIONS,
  OUTREACH_KIND_OPTIONS,
} from '../constants/outreach-options';
import {
  OUTREACH_CHANNEL_FIELD_UID,
  OUTREACH_CONTACT_EMAIL_FIELD_UID,
  OUTREACH_FOLLOW_UP_NUMBER_FIELD_UID,
  OUTREACH_KIND_FIELD_UID,
  OUTREACH_MESSAGE_ID_FIELD_UID,
  OUTREACH_NAME_FIELD_UID,
  OUTREACH_OBJECT_UID,
  OUTREACH_SENT_AT_FIELD_UID,
  OUTREACH_THREAD_ID_FIELD_UID,
} from '../constants/universal-identifiers';

// Emails are written by sync-outreach-emails; LinkedIn has no feed, so BD logs
// those by hand and the default channel is LinkedIn.
export default defineObject({
  universalIdentifier: OUTREACH_OBJECT_UID,
  nameSingular: 'bdOutreach',
  namePlural: 'bdOutreaches',
  labelSingular: 'Outreach message',
  labelPlural: 'Outreach log',
  description: 'One message between BD and a merchant or a partner',
  icon: 'IconMailForward',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: OUTREACH_NAME_FIELD_UID,
  fields: [
    {
      universalIdentifier: OUTREACH_NAME_FIELD_UID,
      type: FieldType.TEXT,
      name: 'name',
      label: 'Subject',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: OUTREACH_CHANNEL_FIELD_UID,
      type: FieldType.SELECT,
      name: 'channel',
      label: 'Channel',
      icon: 'IconMessage',
      defaultValue: `'LINKEDIN'`,
      options: [...OUTREACH_CHANNEL_OPTIONS],
    },
    {
      universalIdentifier: OUTREACH_KIND_FIELD_UID,
      type: FieldType.SELECT,
      name: 'kind',
      label: 'Type',
      icon: 'IconCategory',
      isNullable: true,
      options: [...OUTREACH_KIND_OPTIONS],
    },
    {
      universalIdentifier: OUTREACH_FOLLOW_UP_NUMBER_FIELD_UID,
      type: FieldType.NUMBER,
      name: 'followUpNumber',
      label: 'Follow-up no.',
      icon: 'IconNumbers',
      isNullable: true,
    },
    {
      universalIdentifier: OUTREACH_SENT_AT_FIELD_UID,
      type: FieldType.DATE_TIME,
      name: 'sentAt',
      label: 'Sent at',
      icon: 'IconCalendarEvent',
      isNullable: true,
    },
    {
      universalIdentifier: OUTREACH_CONTACT_EMAIL_FIELD_UID,
      type: FieldType.TEXT,
      name: 'contactEmail',
      label: 'Contact email',
      icon: 'IconMail',
    },
    {
      universalIdentifier: OUTREACH_MESSAGE_ID_FIELD_UID,
      type: FieldType.TEXT,
      name: 'messageId',
      label: 'Message id',
      icon: 'IconHash',
      isNullable: true,
    },
    {
      universalIdentifier: OUTREACH_THREAD_ID_FIELD_UID,
      type: FieldType.TEXT,
      name: 'threadId',
      label: 'Thread id',
      icon: 'IconHash',
      isNullable: true,
    },
  ],
});
