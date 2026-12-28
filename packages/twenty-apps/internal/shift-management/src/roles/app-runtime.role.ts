import { defineApplicationRole } from 'twenty-sdk/define';

import {
  APP_REVIEW_OBJECT_UID,
  APP_RUNTIME_ROLE_UID,
  BONUS_DISPUTE_OBJECT_UID,
  BONUS_ITEM_OBJECT_UID,
  BONUS_MONTH_OBJECT_UID,
  CRISP_CONVERSATION_OBJECT_UID,
  CRISP_MESSAGE_OBJECT_UID,
  CRISP_RESPONSE_WAIT_OBJECT_UID,
  MONTHLY_TIMESHEET_OBJECT_UID,
  SHIFT_ACTIVITY_LOG_OBJECT_UID,
  SHIFT_MEMBER_OBJECT_UID,
  SHIFT_NOTIFICATION_OBJECT_UID,
  SHIFT_OBJECT_UID,
  SHIFT_REQUEST_OBJECT_UID,
  SHIFT_SETTING_OBJECT_UID,
  SHIFT_TEMPLATE_OBJECT_UID,
  SHIFT_WEEK_SUBMISSION_OBJECT_UID,
  SPECIAL_DAY_OBJECT_UID,
  WORKSPACE_MEMBER_OBJECT_UID,
} from '../constants/universal-identifiers';

const fullAccess = {
  canReadObjectRecords: true,
  canUpdateObjectRecords: true,
  canSoftDeleteObjectRecords: true,
  canDestroyObjectRecords: true,
};

const readOnly = {
  canReadObjectRecords: true,
  canUpdateObjectRecords: false,
  canSoftDeleteObjectRecords: false,
  canDestroyObjectRecords: false,
};

// What every route and cron runs as. The routes are the ONLY access path to
// shift data once the workspace Member role loses read/write on these objects
// (DEPLOY.md step "Khoá quyền truy cập trực tiếp"), so the role has to reach
// every row and each route re-applies the per-member scoping the fork's
// findMany/findOne query hooks used to apply.
//
// workspaceMember is read-only and only ever read for a display name — the
// roster and handover routes resolve "FirstName LastName" from it, exactly the
// two fields the fork's loadMemberNames read. crispConversation and
// crispMessage are read-only: the Crisp sync only reads them.
export default defineApplicationRole({
  universalIdentifier: APP_RUNTIME_ROLE_UID,
  label: 'Shift Management runtime',
  description: 'Role the shift routes run as',
  canReadAllObjectRecords: false,
  canUpdateAllObjectRecords: false,
  canSoftDeleteAllObjectRecords: false,
  canDestroyAllObjectRecords: false,
  canUpdateAllSettings: false,
  objectPermissions: [
    { objectUniversalIdentifier: SHIFT_OBJECT_UID, ...fullAccess },
    { objectUniversalIdentifier: SHIFT_TEMPLATE_OBJECT_UID, ...fullAccess },
    { objectUniversalIdentifier: SPECIAL_DAY_OBJECT_UID, ...fullAccess },
    ...[
      SHIFT_MEMBER_OBJECT_UID,
      SHIFT_SETTING_OBJECT_UID,
      SHIFT_WEEK_SUBMISSION_OBJECT_UID,
      SHIFT_REQUEST_OBJECT_UID,
      CRISP_RESPONSE_WAIT_OBJECT_UID,
      MONTHLY_TIMESHEET_OBJECT_UID,
      SHIFT_ACTIVITY_LOG_OBJECT_UID,
      SHIFT_NOTIFICATION_OBJECT_UID,
      APP_REVIEW_OBJECT_UID,
      BONUS_ITEM_OBJECT_UID,
      BONUS_DISPUTE_OBJECT_UID,
      BONUS_MONTH_OBJECT_UID,
    ].map((objectUniversalIdentifier) => ({
      objectUniversalIdentifier,
      ...fullAccess,
    })),
    { objectUniversalIdentifier: CRISP_CONVERSATION_OBJECT_UID, ...readOnly },
    { objectUniversalIdentifier: CRISP_MESSAGE_OBJECT_UID, ...readOnly },
    { objectUniversalIdentifier: WORKSPACE_MEMBER_OBJECT_UID, ...readOnly },
  ],
});
