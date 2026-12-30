import { defineView, ViewType } from 'twenty-sdk/define';

import {
  OWNER_ON_PARTNER_FIELD_UID,
  PARTNER_CONTACT_NAME_FIELD_UID,
  PARTNER_EMAIL_FIELD_UID,
  PARTNER_FIELDS_VIEW_UID,
  PARTNER_IS_REGISTERED_FIELD_UID,
  PARTNER_JOB_TITLE_FIELD_UID,
  PARTNER_LINKEDIN_FIELD_UID,
  PARTNER_NEXT_FOLLOW_UP_AT_FIELD_UID,
  PARTNER_OBJECT_UID,
  PARTNER_STATUS_FIELD_UID,
  PARTNER_TYPE_FIELD_UID,
  PARTNER_WEBSITE_FIELD_UID,
} from '../constants/universal-identifiers';

// Read by the Fields widget of the partner record page.
export default defineView({
  universalIdentifier: PARTNER_FIELDS_VIEW_UID,
  name: 'Partner fields',
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: ViewType.FIELDS_WIDGET,
  icon: 'IconList',
  position: 0,
  fields: [
    {
      universalIdentifier: '83d84305-39f0-4524-bd01-a6b98c1051c6',
      fieldMetadataUniversalIdentifier: PARTNER_STATUS_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: 'a653a5d5-6a8f-47d2-a853-cff74365075c',
      fieldMetadataUniversalIdentifier: PARTNER_NEXT_FOLLOW_UP_AT_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '7655f180-1f93-4862-abed-039ab5811412',
      fieldMetadataUniversalIdentifier: PARTNER_TYPE_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: 'd2b58571-3f8b-42b9-b2ec-df9b88ccfb77',
      fieldMetadataUniversalIdentifier: PARTNER_IS_REGISTERED_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '51e5801e-8f71-416e-8cc1-877e19c46d43',
      fieldMetadataUniversalIdentifier: PARTNER_CONTACT_NAME_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: 'a36004d9-c80b-4937-9da2-6815b27fd36f',
      fieldMetadataUniversalIdentifier: PARTNER_JOB_TITLE_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '57d15759-1220-4ff9-8f48-6073e262547d',
      fieldMetadataUniversalIdentifier: PARTNER_EMAIL_FIELD_UID,
      position: 6,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '2021fa04-aa2f-4015-b132-96cbcb6d2a92',
      fieldMetadataUniversalIdentifier: PARTNER_LINKEDIN_FIELD_UID,
      position: 7,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '960761d1-e407-4c9a-a12e-86f0dcdd0d11',
      fieldMetadataUniversalIdentifier: PARTNER_WEBSITE_FIELD_UID,
      position: 8,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '2693cc70-032b-4bf4-944f-847382397d4f',
      fieldMetadataUniversalIdentifier: OWNER_ON_PARTNER_FIELD_UID,
      position: 9,
      isVisible: true,
      size: 100,
    },
  ],
});
