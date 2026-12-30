import { defineView, ViewSortDirection, ViewType } from 'twenty-sdk/define';

import {
  ALL_OUTREACHES_VIEW_UID,
  OUTREACH_CHANNEL_FIELD_UID,
  OUTREACH_CONTACT_EMAIL_FIELD_UID,
  OUTREACH_FOLLOW_UP_NUMBER_FIELD_UID,
  OUTREACH_KIND_FIELD_UID,
  OUTREACH_NAME_FIELD_UID,
  OUTREACH_OBJECT_UID,
  OUTREACH_SENT_AT_FIELD_UID,
  PARTNER_ON_OUTREACH_FIELD_UID,
  PROSPECT_ON_OUTREACH_FIELD_UID,
} from '../constants/universal-identifiers';

export default defineView({
  universalIdentifier: ALL_OUTREACHES_VIEW_UID,
  name: 'Outreach log',
  objectUniversalIdentifier: OUTREACH_OBJECT_UID,
  type: ViewType.TABLE,
  icon: 'IconMailForward',
  position: 0,
  fields: [
    {
      universalIdentifier: 'c32d880f-4bee-49a2-82ab-37acb1cddd8b',
      fieldMetadataUniversalIdentifier: OUTREACH_NAME_FIELD_UID,
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: '805fad83-3637-4042-92f2-84e05d9f5043',
      fieldMetadataUniversalIdentifier: OUTREACH_KIND_FIELD_UID,
      position: 1,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: '6d26ce9b-29dd-4792-b46f-f4763ca137b6',
      fieldMetadataUniversalIdentifier: OUTREACH_FOLLOW_UP_NUMBER_FIELD_UID,
      position: 2,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'aec4c9c8-4b14-4c93-922f-5fb4ee887394',
      fieldMetadataUniversalIdentifier: OUTREACH_SENT_AT_FIELD_UID,
      position: 3,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '81fc750b-d647-4bfa-a156-1d7128d5b4ba',
      fieldMetadataUniversalIdentifier: OUTREACH_CHANNEL_FIELD_UID,
      position: 4,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '6d3481c3-7112-42a8-b1c1-9fed4856cd06',
      fieldMetadataUniversalIdentifier: OUTREACH_CONTACT_EMAIL_FIELD_UID,
      position: 5,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '49abc2ed-bd00-4425-98e8-7409b4e10797',
      fieldMetadataUniversalIdentifier: PROSPECT_ON_OUTREACH_FIELD_UID,
      position: 6,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'd972b253-878a-48a4-a096-19fe02f926f8',
      fieldMetadataUniversalIdentifier: PARTNER_ON_OUTREACH_FIELD_UID,
      position: 7,
      isVisible: true,
      size: 180,
    },
  ],
  sorts: [
    {
      universalIdentifier: '141b0e0e-597a-45e2-935f-b2b01cc37b4b',
      fieldMetadataUniversalIdentifier: OUTREACH_SENT_AT_FIELD_UID,
      direction: ViewSortDirection.DESC,
    },
  ],
});
