import {
  defineView,
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
} from 'twenty-sdk/define';

import { CURRENT_RECORD_FILTER_VALUE } from '../constants/current-record-filter-value';
import {
  OUTREACH_CHANNEL_FIELD_UID,
  OUTREACH_CONTACT_EMAIL_FIELD_UID,
  OUTREACH_FOLLOW_UP_NUMBER_FIELD_UID,
  OUTREACH_KIND_FIELD_UID,
  OUTREACH_NAME_FIELD_UID,
  OUTREACH_OBJECT_UID,
  OUTREACH_SENT_AT_FIELD_UID,
  PROSPECT_ON_OUTREACH_FIELD_UID,
  PROSPECT_OUTREACHES_VIEW_UID,
} from '../constants/universal-identifiers';

export default defineView({
  universalIdentifier: PROSPECT_OUTREACHES_VIEW_UID,
  name: 'Outreach on a prospect',
  objectUniversalIdentifier: OUTREACH_OBJECT_UID,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconMailForward',
  position: 1,
  fields: [
    {
      universalIdentifier: '7ec9336b-5b23-42cc-8440-78ea887d349b',
      fieldMetadataUniversalIdentifier: OUTREACH_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: 'f20a4034-abff-48b5-b802-b68d211f79c1',
      fieldMetadataUniversalIdentifier: OUTREACH_KIND_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: 'b71b9d6b-0799-478e-882a-416e0284c0d5',
      fieldMetadataUniversalIdentifier: OUTREACH_FOLLOW_UP_NUMBER_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '9e014253-f05f-43ad-8f9c-8956ff700602',
      fieldMetadataUniversalIdentifier: OUTREACH_SENT_AT_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 190,
    },
    {
      universalIdentifier: 'b6935605-163a-4b21-8151-2116c45a39dc',
      fieldMetadataUniversalIdentifier: OUTREACH_CHANNEL_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'b48736d7-1730-4b3a-8528-ea20a14b25f9',
      fieldMetadataUniversalIdentifier: OUTREACH_CONTACT_EMAIL_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 200,
    },
  ],
  filters: [
    {
      universalIdentifier: 'ece11919-0948-4040-9402-f43d668253d8',
      fieldMetadataUniversalIdentifier: PROSPECT_ON_OUTREACH_FIELD_UID,
      operand: ViewFilterOperand.IS,
      value: CURRENT_RECORD_FILTER_VALUE,
    },
  ],
  sorts: [
    {
      universalIdentifier: 'ff4b7604-5ddf-49e6-b952-d7d53e72825d',
      fieldMetadataUniversalIdentifier: OUTREACH_SENT_AT_FIELD_UID,
      direction: ViewSortDirection.DESC,
    },
  ],
});
