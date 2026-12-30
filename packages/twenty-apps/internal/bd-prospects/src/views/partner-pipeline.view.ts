import { defineView, ViewType } from 'twenty-sdk/define';

import { PARTNER_STATUS_OPTIONS } from '../constants/partner-options';
import {
  OWNER_ON_PARTNER_FIELD_UID,
  PARTNER_CONTACT_NAME_FIELD_UID,
  PARTNER_NAME_FIELD_UID,
  PARTNER_NEXT_FOLLOW_UP_AT_FIELD_UID,
  PARTNER_OBJECT_UID,
  PARTNER_PIPELINE_VIEW_UID,
  PARTNER_STATUS_FIELD_UID,
  PARTNER_TYPE_FIELD_UID,
} from '../constants/universal-identifiers';

const GROUP_IDS = [
  'a260af09-24ef-4a8f-91f7-f3e1160f48bd',
  'fe2f6286-766f-4b80-ba49-c6b185d12716',
  '0b6803ea-3c27-468d-8b14-c5ffe2d499a3',
  '12680619-8533-4a8d-8c5f-f8e529e1b08c',
  '4064062a-151a-46e3-bfe4-be369802a92f',
  'ca82e134-1c00-43b8-b83f-761aa129894e',
  '019b2b19-2b37-40ee-b778-24c3113cfeaf',
  'd58e9cc8-f5f0-4add-9fea-5902dd66c008',
];

export default defineView({
  universalIdentifier: PARTNER_PIPELINE_VIEW_UID,
  name: 'Partner pipeline',
  objectUniversalIdentifier: PARTNER_OBJECT_UID,
  type: ViewType.KANBAN,
  icon: 'IconLayoutKanban',
  position: 0,
  mainGroupByFieldMetadataUniversalIdentifier: PARTNER_STATUS_FIELD_UID,
  fields: [
    {
      universalIdentifier: 'c25549ce-ae8f-45c0-b09a-c5cd35331c7e',
      fieldMetadataUniversalIdentifier: PARTNER_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '8a852dd8-e46e-4527-83e5-01a8acc0fe81',
      fieldMetadataUniversalIdentifier: PARTNER_STATUS_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: '8d927a05-1137-448c-b56e-fe0543e95a9b',
      fieldMetadataUniversalIdentifier: PARTNER_CONTACT_NAME_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '388185ae-24e8-458e-bf0b-acb21f2b17f9',
      fieldMetadataUniversalIdentifier: PARTNER_TYPE_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: 'da7c3a37-ae7c-4e0c-aba4-ae17d8437531',
      fieldMetadataUniversalIdentifier: PARTNER_NEXT_FOLLOW_UP_AT_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: '279704fd-f108-4acd-9fce-11e57378ec64',
      fieldMetadataUniversalIdentifier: OWNER_ON_PARTNER_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 150,
    },
  ],
  groups: PARTNER_STATUS_OPTIONS.map((option, index) => ({
    universalIdentifier: GROUP_IDS[index],
    fieldValue: option.value,
    position: index,
    isVisible: true,
  })),
});
