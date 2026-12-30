import { defineObject, FieldType } from 'twenty-sdk/define';

import { LEAD_STATUS_OPTIONS } from '../constants/lead-options';
import {
  LEAD_APP_FIELD_UID,
  LEAD_CLAIMED_AT_FIELD_UID,
  LEAD_CLOSED_AT_FIELD_UID,
  LEAD_CLOSE_REASON_FIELD_UID,
  LEAD_HOLDER_EMAIL_FIELD_UID,
  LEAD_INSTALLED_AT_FIELD_UID,
  LEAD_LAST_CONTACT_AT_FIELD_UID,
  LEAD_LEAD_HUB_ID_FIELD_UID,
  LEAD_LEAD_HUB_UPDATED_AT_FIELD_UID,
  LEAD_NAME_FIELD_UID,
  LEAD_OBJECT_UID,
  LEAD_PAID_AT_FIELD_UID,
  LEAD_REACHED_AT_FIELD_UID,
  LEAD_REACH_LATER_UNTIL_FIELD_UID,
  LEAD_REPLIED_AT_FIELD_UID,
  LEAD_SHOP_FIELD_UID,
  LEAD_SHOP_NAME_FIELD_UID,
  LEAD_STATUS_FIELD_UID,
} from '../constants/universal-identifiers';

const instantField = (
  universalIdentifier: string,
  name: string,
  label: string,
) => ({
  universalIdentifier,
  type: FieldType.DATE_TIME as const,
  name,
  label,
  icon: 'IconCalendarEvent',
  isNullable: true as const,
});

// Written only by sync-lead-hub: Lead Hub owns these rows and overwrites them.
// The app is text because a relation to `app` would hide leads from narrow
// roles, as with calls.
export default defineObject({
  universalIdentifier: LEAD_OBJECT_UID,
  nameSingular: 'bdLead',
  namePlural: 'bdLeads',
  labelSingular: 'Lead',
  labelPlural: 'Leads',
  description: 'A shop a BD member claimed in Lead Hub',
  icon: 'IconTargetArrow',
  isSearchable: true,
  labelIdentifierFieldMetadataUniversalIdentifier: LEAD_NAME_FIELD_UID,
  fields: [
    {
      universalIdentifier: LEAD_NAME_FIELD_UID,
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: LEAD_LEAD_HUB_ID_FIELD_UID,
      type: FieldType.TEXT,
      name: 'leadHubId',
      label: 'Lead Hub id',
      icon: 'IconHash',
      isNullable: true,
      isUnique: true,
    },
    {
      universalIdentifier: LEAD_SHOP_FIELD_UID,
      type: FieldType.TEXT,
      name: 'shop',
      label: 'Shop',
      icon: 'IconBuildingStore',
    },
    {
      universalIdentifier: LEAD_SHOP_NAME_FIELD_UID,
      type: FieldType.TEXT,
      name: 'shopName',
      label: 'Shop name',
      icon: 'IconBuildingStore',
    },
    {
      universalIdentifier: LEAD_APP_FIELD_UID,
      type: FieldType.TEXT,
      name: 'app',
      label: 'App',
      icon: 'IconApps',
    },
    {
      universalIdentifier: LEAD_STATUS_FIELD_UID,
      type: FieldType.SELECT,
      name: 'status',
      label: 'Status',
      icon: 'IconProgress',
      isNullable: true,
      options: [...LEAD_STATUS_OPTIONS],
    },
    {
      universalIdentifier: LEAD_CLOSE_REASON_FIELD_UID,
      type: FieldType.TEXT,
      name: 'closeReason',
      label: 'Close reason',
      icon: 'IconCircleX',
    },
    {
      universalIdentifier: LEAD_HOLDER_EMAIL_FIELD_UID,
      type: FieldType.TEXT,
      name: 'holderEmail',
      label: 'Holder email',
      icon: 'IconMail',
    },
    instantField(LEAD_CLAIMED_AT_FIELD_UID, 'claimedAt', 'Claimed at'),
    instantField(LEAD_REACHED_AT_FIELD_UID, 'reachedAt', 'Reached at'),
    instantField(
      LEAD_LAST_CONTACT_AT_FIELD_UID,
      'lastContactAt',
      'Last contact at',
    ),
    instantField(LEAD_REPLIED_AT_FIELD_UID, 'repliedAt', 'Replied at'),
    {
      universalIdentifier: LEAD_REACH_LATER_UNTIL_FIELD_UID,
      type: FieldType.DATE,
      name: 'reachLaterUntil',
      label: 'Reach later until',
      icon: 'IconCalendarDue',
      isNullable: true,
    },
    instantField(LEAD_INSTALLED_AT_FIELD_UID, 'installedAt', 'Installed at'),
    instantField(LEAD_PAID_AT_FIELD_UID, 'paidAt', 'Paid at'),
    instantField(LEAD_CLOSED_AT_FIELD_UID, 'closedAt', 'Closed at'),
    instantField(
      LEAD_LEAD_HUB_UPDATED_AT_FIELD_UID,
      'leadHubUpdatedAt',
      'Updated in Lead Hub',
    ),
  ],
});
