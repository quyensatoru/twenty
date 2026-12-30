import {
  defineView,
  ViewFilterOperand,
  ViewSortDirection,
  ViewType,
} from 'twenty-sdk/define';

import { CURRENT_RECORD_FILTER_VALUE } from '../constants/current-record-filter-value';
import {
  CALL_HELD_AT_FIELD_UID,
  CALL_NAME_FIELD_UID,
  CALL_NEXT_STEP_FIELD_UID,
  CALL_OBJECT_UID,
  CALL_STATUS_FIELD_UID,
  CALL_SUMMARY_FIELD_UID,
  OWNER_ON_CALL_FIELD_UID,
  PROSPECT_CALLS_VIEW_UID,
  PROSPECT_ON_CALL_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineView({
  universalIdentifier: PROSPECT_CALLS_VIEW_UID,
  name: 'Calls on a prospect',
  objectUniversalIdentifier: CALL_OBJECT_UID,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconPhone',
  position: 1,
  fields: [
    {
      universalIdentifier: '49139a74-d6c4-453c-8cac-d9d30a3cbd96',
      fieldMetadataUniversalIdentifier: CALL_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '1eb2c800-7fb3-4a11-9535-2fccb139f70b',
      fieldMetadataUniversalIdentifier: CALL_HELD_AT_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 190,
    },
    {
      universalIdentifier: 'ba67e625-4596-419a-b73b-9d84f52f36a3',
      fieldMetadataUniversalIdentifier: CALL_STATUS_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: '31a57278-014f-439e-a99f-9eb6a95d6806',
      fieldMetadataUniversalIdentifier: CALL_SUMMARY_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: 'ded5ae37-765d-4c99-a2a7-bb3b6e76fc67',
      fieldMetadataUniversalIdentifier: CALL_NEXT_STEP_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '393ff307-5e3d-497f-847c-8ab17d81bb1a',
      fieldMetadataUniversalIdentifier: OWNER_ON_CALL_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 150,
    },
  ],
  filters: [
    {
      universalIdentifier: '876c3f1c-0b6a-4488-98ac-144afa62a23e',
      fieldMetadataUniversalIdentifier: PROSPECT_ON_CALL_FIELD_UID,
      operand: ViewFilterOperand.IS,
      value: CURRENT_RECORD_FILTER_VALUE,
    },
  ],
  sorts: [
    {
      universalIdentifier: 'ab01da80-3900-4896-883c-266c179759ce',
      fieldMetadataUniversalIdentifier: CALL_HELD_AT_FIELD_UID,
      direction: ViewSortDirection.DESC,
    },
  ],
});
