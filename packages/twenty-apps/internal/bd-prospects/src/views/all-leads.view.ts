import { defineView, ViewSortDirection, ViewType } from 'twenty-sdk/define';

import {
  ALL_LEADS_VIEW_UID,
  LEAD_APP_FIELD_UID,
  LEAD_CLAIMED_AT_FIELD_UID,
  LEAD_LAST_CONTACT_AT_FIELD_UID,
  LEAD_NAME_FIELD_UID,
  LEAD_OBJECT_UID,
  LEAD_REACH_LATER_UNTIL_FIELD_UID,
  LEAD_STATUS_FIELD_UID,
  OWNER_ON_LEAD_FIELD_UID,
  PROSPECT_ON_LEAD_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineView({
  universalIdentifier: ALL_LEADS_VIEW_UID,
  name: 'Leads',
  objectUniversalIdentifier: LEAD_OBJECT_UID,
  type: ViewType.TABLE,
  icon: 'IconTargetArrow',
  position: 0,
  fields: [
    {
      universalIdentifier: 'db39bbf7-762f-4559-87ab-79926bb4e8af',
      fieldMetadataUniversalIdentifier: LEAD_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '784cdc6c-4362-4432-856c-22901ff49cf1',
      fieldMetadataUniversalIdentifier: PROSPECT_ON_LEAD_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'a47269ba-6118-4c75-ac3a-e9ba1ae8e346',
      fieldMetadataUniversalIdentifier: LEAD_APP_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '670af84d-1ca8-45b8-9232-12a14f86b090',
      fieldMetadataUniversalIdentifier: LEAD_STATUS_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: '7524d974-f5ce-4bf0-9894-a2a5d7d0334b',
      fieldMetadataUniversalIdentifier: OWNER_ON_LEAD_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: 'fb418d66-e773-4e4d-b7b3-bdc9d2f5cef0',
      fieldMetadataUniversalIdentifier: LEAD_LAST_CONTACT_AT_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '246f29c5-eb3c-4c01-b9e2-f32d7df03bcd',
      fieldMetadataUniversalIdentifier: LEAD_REACH_LATER_UNTIL_FIELD_UID,
      position: 6,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: 'e7398ace-74e1-45a0-aa74-1a444ebaf0b2',
      fieldMetadataUniversalIdentifier: LEAD_CLAIMED_AT_FIELD_UID,
      position: 7,
      isVisible: true,
      size: 160,
    },
  ],
  sorts: [
    {
      universalIdentifier: '77e69333-1693-4ba2-975f-1aeec6e60e5d',
      fieldMetadataUniversalIdentifier: LEAD_CLAIMED_AT_FIELD_UID,
      direction: ViewSortDirection.DESC,
    },
  ],
});
