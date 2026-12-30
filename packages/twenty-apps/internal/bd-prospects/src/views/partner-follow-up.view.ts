import {
  defineView,
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
} from 'twenty-sdk/define';

import { PARTNER_CLOSED_STATUSES } from '../constants/partner-options';
import {
  OWNER_ON_PARTNER_FIELD_UID,
  PARTNER_CONTACT_NAME_FIELD_UID,
  PARTNER_EMAIL_FIELD_UID,
  PARTNER_FOLLOW_UP_VIEW_UID,
  PARTNER_NAME_FIELD_UID,
  PARTNER_NEXT_FOLLOW_UP_AT_FIELD_UID,
  PARTNER_OBJECT_UID,
  PARTNER_STATUS_FIELD_UID,
  PARTNER_TYPE_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineView({
  universalIdentifier: PARTNER_FOLLOW_UP_VIEW_UID,
  name: 'Open partners by follow-up',
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: ViewType.TABLE,
  icon: 'IconCalendarDue',
  position: 1,
  fields: [
    {
      universalIdentifier: '745bfba8-ad69-4ec9-81c2-c39c76c26b03',
      fieldMetadataUniversalIdentifier: PARTNER_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '11d5fcf0-4977-439c-b090-6e25cc8fe99e',
      fieldMetadataUniversalIdentifier: PARTNER_NEXT_FOLLOW_UP_AT_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: '24faa762-d6b5-4163-9de6-e6a828ad76ac',
      fieldMetadataUniversalIdentifier: PARTNER_STATUS_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: 'db9c7694-8b25-44e8-a2b2-35f0a5a2421e',
      fieldMetadataUniversalIdentifier: PARTNER_CONTACT_NAME_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: 'bc5afb78-8f2b-40d0-bef1-20b1f68dbf61',
      fieldMetadataUniversalIdentifier: PARTNER_EMAIL_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '7735de07-bd32-44ad-ac51-9a5e30c7cb35',
      fieldMetadataUniversalIdentifier: PARTNER_TYPE_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: '300f27a2-02e4-40a9-815e-3bac1083859d',
      fieldMetadataUniversalIdentifier: OWNER_ON_PARTNER_FIELD_UID,
      position: 6,
      isVisible: true,
      size: 150,
    },
  ],
  filters: [
    {
      universalIdentifier: 'decf0476-ad1a-4107-a08b-f82971280c2e',
      fieldMetadataUniversalIdentifier: PARTNER_STATUS_FIELD_UID,
      operand: ViewFilterOperand.IS_NOT,
      value: [...PARTNER_CLOSED_STATUSES],
    },
  ],
  sorts: [
    {
      universalIdentifier: '52521de7-883d-4840-b017-06b8c4c4cde5',
      fieldMetadataUniversalIdentifier: PARTNER_NEXT_FOLLOW_UP_AT_FIELD_UID,
      direction: ViewSortDirection.ASC,
    },
  ],
});
