import { defineObject, FieldType } from 'twenty-sdk/define';

import {
  SHIFT_WEEK_SUBMISSION_FIRST_SUBMITTED_AT_FIELD_UID,
  SHIFT_WEEK_SUBMISSION_LAST_SUBMITTED_AT_FIELD_UID,
  SHIFT_WEEK_SUBMISSION_MEMBER_ID_FIELD_UID,
  SHIFT_WEEK_SUBMISSION_NAME_FIELD_UID,
  SHIFT_WEEK_SUBMISSION_OBJECT_UID,
  SHIFT_WEEK_SUBMISSION_WEEK_START_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineObject({
  universalIdentifier: SHIFT_WEEK_SUBMISSION_OBJECT_UID,
  nameSingular: 'shiftWeekSubmission',
  namePlural: 'shiftWeekSubmissions',
  labelSingular: 'Shift Week Submission',
  labelPlural: 'Shift Week Submissions',
  description: 'One member submitting the registration of one week',
  icon: 'IconCalendarCheck',
  isSearchable: false,
  labelIdentifierFieldMetadataUniversalIdentifier:
    SHIFT_WEEK_SUBMISSION_NAME_FIELD_UID,
  fields: [
    {
      universalIdentifier: SHIFT_WEEK_SUBMISSION_NAME_FIELD_UID,
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      description: 'Auto-generated "<member> · week <Monday>"',
      icon: 'IconAbc',
      isNullable: false,
      defaultValue: "''",
    },
    {
      universalIdentifier: SHIFT_WEEK_SUBMISSION_WEEK_START_FIELD_UID,
      type: FieldType.TEXT,
      name: 'weekStart',
      label: 'Week start',
      description: 'YYYY-MM-DD of the Monday, ICT',
      icon: 'IconCalendarEvent',
      isNullable: true,
    },
    {
      universalIdentifier: SHIFT_WEEK_SUBMISSION_MEMBER_ID_FIELD_UID,
      type: FieldType.TEXT,
      name: 'memberId',
      label: 'Member id',
      description: 'workspaceMember id',
      icon: 'IconUser',
      isNullable: true,
    },
    {
      universalIdentifier: SHIFT_WEEK_SUBMISSION_FIRST_SUBMITTED_AT_FIELD_UID,
      type: FieldType.DATE_TIME,
      name: 'firstSubmittedAt',
      label: 'First submitted at',
      description: 'First time the week was submitted',
      icon: 'IconSend',
      isNullable: true,
    },
    {
      universalIdentifier: SHIFT_WEEK_SUBMISSION_LAST_SUBMITTED_AT_FIELD_UID,
      type: FieldType.DATE_TIME,
      name: 'lastSubmittedAt',
      label: 'Last submitted at',
      description: 'Latest resubmission of the week',
      icon: 'IconSend',
      isNullable: true,
    },
  ],
});
