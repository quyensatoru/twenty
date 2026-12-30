import {
  defineApplicationRole,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  APP_OBJECT_UID,
  CALL_OBJECT_UID,
  CRISP_CONVERSATION_OBJECT_UID,
  LEAD_OBJECT_UID,
  MERCHANT_OBJECT_UID,
  OUTREACH_OBJECT_UID,
  PARTNER_OBJECT_UID,
  PROSPECT_OBJECT_UID,
  UPSELL_DEAL_OBJECT_UID,
} from '../constants/universal-identifiers';

export const APP_RUNTIME_ROLE_UID = '5de4ec17-4cf3-49b5-a18c-75b75b263883';

const readWrite = {
  canReadObjectRecords: true,
  canUpdateObjectRecords: true,
  canSoftDeleteObjectRecords: false,
  canDestroyObjectRecords: false,
};

// Lead Hub reports leads and calls that left the division; the sync has to
// remove them.
const readWriteDelete = {
  ...readWrite,
  canSoftDeleteObjectRecords: true,
};

const readOnly = {
  canReadObjectRecords: true,
  canUpdateObjectRecords: false,
  canSoftDeleteObjectRecords: false,
  canDestroyObjectRecords: false,
};

// Role the app's own jobs run as. Narrow on purpose: the sync reads merchants
// and conversations and writes prospects and deals. Reading merchants also needs
// app-scope bypass, which machine contexts get automatically
// (should-bypass-app-scope.util.ts).
export default defineApplicationRole({
  universalIdentifier: APP_RUNTIME_ROLE_UID,
  label: 'BD Prospects runtime',
  description: 'Role the BD Prospects jobs run as',
  canReadAllObjectRecords: false,
  canUpdateAllObjectRecords: false,
  canSoftDeleteAllObjectRecords: false,
  canDestroyAllObjectRecords: false,
  canUpdateAllSettings: false,
  objectPermissions: [
    { objectUniversalIdentifier: PROSPECT_OBJECT_UID, ...readWrite },
    { objectUniversalIdentifier: UPSELL_DEAL_OBJECT_UID, ...readWrite },
    { objectUniversalIdentifier: MERCHANT_OBJECT_UID, ...readWrite },
    // The BD pages are capped by this role as well as by the member's own.
    { objectUniversalIdentifier: PARTNER_OBJECT_UID, ...readWrite },
    { objectUniversalIdentifier: OUTREACH_OBJECT_UID, ...readWrite },
    { objectUniversalIdentifier: CALL_OBJECT_UID, ...readWriteDelete },
    { objectUniversalIdentifier: LEAD_OBJECT_UID, ...readWriteDelete },
    ...[
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.note,
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.noteTarget,
    ].map(({ universalIdentifier }) => ({
      objectUniversalIdentifier: universalIdentifier,
      ...readWrite,
    })),
    ...[
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.workspaceMember,
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.message,
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.messageParticipant,
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.messageChannelMessageAssociation,
    ].map(({ universalIdentifier }) => ({
      objectUniversalIdentifier: universalIdentifier,
      ...readOnly,
    })),
    { objectUniversalIdentifier: CRISP_CONVERSATION_OBJECT_UID, ...readOnly },
    // Read-only: the sync resolves app ids to the keys written into
    // prospect.appsUsed, it never edits the app registry.
    { objectUniversalIdentifier: APP_OBJECT_UID, ...readOnly },
  ],
});
