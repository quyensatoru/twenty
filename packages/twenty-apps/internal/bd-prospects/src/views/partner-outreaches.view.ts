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
  PARTNER_ON_OUTREACH_FIELD_UID,
  PARTNER_OUTREACHES_VIEW_UID,
} from '../constants/universal-identifiers';

export default defineView({
  universalIdentifier: PARTNER_OUTREACHES_VIEW_UID,
  name: 'Outreach on a partner',
  objectUniversalIdentifier: OUTREACH_OBJECT_UID,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconMailForward',
  position: 1,
  fields: [
    {
      universalIdentifier: '44079ccb-50b7-4f2b-a3ef-3667ac41cc7b',
      fieldMetadataUniversalIdentifier: OUTREACH_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: '31845b27-86c3-4c3f-b451-8cf358d61509',
      fieldMetadataUniversalIdentifier: OUTREACH_KIND_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: '77f9af72-a040-4d24-b342-0b7f0100c97e',
      fieldMetadataUniversalIdentifier: OUTREACH_FOLLOW_UP_NUMBER_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '7f3d76f2-cc2f-4d03-a991-665f69d0ce94',
      fieldMetadataUniversalIdentifier: OUTREACH_SENT_AT_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 190,
    },
    {
      universalIdentifier: '1886ca3e-b02f-4be5-9256-6931393a63d4',
      fieldMetadataUniversalIdentifier: OUTREACH_CHANNEL_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '61f3eaa0-2787-4763-819f-63615ca8c35e',
      fieldMetadataUniversalIdentifier: OUTREACH_CONTACT_EMAIL_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 200,
    },
  ],
  filters: [
    {
      universalIdentifier: 'a39ad4b8-49a5-4c18-8d11-60fdc2d2000d',
      fieldMetadataUniversalIdentifier: PARTNER_ON_OUTREACH_FIELD_UID,
      operand: ViewFilterOperand.IS,
      value: CURRENT_RECORD_FILTER_VALUE,
    },
  ],
  sorts: [
    {
      universalIdentifier: '9c0c2853-6578-45ff-bf88-a52a5cd708cd',
      fieldMetadataUniversalIdentifier: OUTREACH_SENT_AT_FIELD_UID,
      direction: ViewSortDirection.DESC,
    },
  ],
});
