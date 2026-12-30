import { defineView, ViewSortDirection, ViewType } from 'twenty-sdk/define';

import {
  ALL_CALLS_VIEW_UID,
  CALL_HELD_AT_FIELD_UID,
  CALL_NAME_FIELD_UID,
  CALL_NEXT_STEP_FIELD_UID,
  CALL_OBJECT_UID,
  CALL_STATUS_FIELD_UID,
  CALL_SUMMARY_FIELD_UID,
  OWNER_ON_CALL_FIELD_UID,
  PARTNER_ON_CALL_FIELD_UID,
  PROSPECT_ON_CALL_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineView({
  universalIdentifier: ALL_CALLS_VIEW_UID,
  name: 'All calls',
  objectUniversalIdentifier: CALL_OBJECT_UID,
  type: ViewType.TABLE,
  icon: 'IconPhone',
  position: 0,
  fields: [
    {
      universalIdentifier: '94802309-d1d4-417e-848a-4a3e3260d4bd',
      fieldMetadataUniversalIdentifier: CALL_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '8a262207-755e-4fdc-94b5-c84a85c612b1',
      fieldMetadataUniversalIdentifier: CALL_HELD_AT_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '30c5f134-b7c7-49f2-8cea-4c77cfa8de0b',
      fieldMetadataUniversalIdentifier: CALL_STATUS_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: 'db86e242-04b9-4e42-8d73-b6a62691bfd9',
      fieldMetadataUniversalIdentifier: PROSPECT_ON_CALL_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'ec17ca08-376b-44aa-abfd-e09cbd4cf4c2',
      fieldMetadataUniversalIdentifier: PARTNER_ON_CALL_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'c2eba0b1-52c5-4acd-8696-2a13a60f3f29',
      fieldMetadataUniversalIdentifier: CALL_SUMMARY_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: '028ceaae-f572-4718-a989-750487614206',
      fieldMetadataUniversalIdentifier: CALL_NEXT_STEP_FIELD_UID,
      position: 6,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'af0da5ce-91d5-49de-a60a-6e43984c575c',
      fieldMetadataUniversalIdentifier: OWNER_ON_CALL_FIELD_UID,
      position: 7,
      isVisible: true,
      size: 150,
    },
  ],
  sorts: [
    {
      universalIdentifier: '48e78d49-bd5a-4b4b-8fd1-f1d056343a3d',
      fieldMetadataUniversalIdentifier: CALL_HELD_AT_FIELD_UID,
      direction: ViewSortDirection.DESC,
    },
  ],
});
