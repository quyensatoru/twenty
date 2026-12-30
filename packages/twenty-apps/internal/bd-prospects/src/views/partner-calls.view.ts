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
  PARTNER_CALLS_VIEW_UID,
  PARTNER_ON_CALL_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineView({
  universalIdentifier: PARTNER_CALLS_VIEW_UID,
  name: 'Calls on a partner',
  objectUniversalIdentifier: CALL_OBJECT_UID,
  type: ViewType.TABLE_WIDGET,
  icon: 'IconPhone',
  position: 1,
  fields: [
    {
      universalIdentifier: 'faf8646a-443d-4769-933a-a9a4e9677c21',
      fieldMetadataUniversalIdentifier: CALL_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: 'd5c69748-3750-4e28-8231-6e7b216bb2da',
      fieldMetadataUniversalIdentifier: CALL_HELD_AT_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 190,
    },
    {
      universalIdentifier: '0a8b913b-1492-4965-a098-ac53679645c2',
      fieldMetadataUniversalIdentifier: CALL_STATUS_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: 'abeeb3b6-440a-4497-97a3-0927b412b39c',
      fieldMetadataUniversalIdentifier: CALL_SUMMARY_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: 'f42a03e5-5d5c-4514-83e4-64cc787acd4d',
      fieldMetadataUniversalIdentifier: CALL_NEXT_STEP_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '1b829ff3-a5bb-4e18-ba52-96ec75540945',
      fieldMetadataUniversalIdentifier: OWNER_ON_CALL_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 150,
    },
  ],
  filters: [
    {
      universalIdentifier: 'b5ea66a0-eca6-441e-826c-b7e233a408f8',
      fieldMetadataUniversalIdentifier: PARTNER_ON_CALL_FIELD_UID,
      operand: ViewFilterOperand.IS,
      value: CURRENT_RECORD_FILTER_VALUE,
    },
  ],
  sorts: [
    {
      universalIdentifier: 'a125ea10-c7d3-405c-bddc-c456441523e5',
      fieldMetadataUniversalIdentifier: CALL_HELD_AT_FIELD_UID,
      direction: ViewSortDirection.DESC,
    },
  ],
});
