import { defineIndex } from 'twenty-sdk/define';

import {
  SHIFT_NOTIFICATION_DEDUPE_KEY_FIELD_UID,
  SHIFT_NOTIFICATION_DEDUPE_KEY_INDEX_FIELD_UID,
  SHIFT_NOTIFICATION_DEDUPE_KEY_INDEX_UID,
  SHIFT_NOTIFICATION_OBJECT_UID,
} from '../constants/universal-identifiers';

// Unique on purpose: a cron tick that runs twice must fail the second insert
// instead of notifying twice.
export default defineIndex({
  universalIdentifier: SHIFT_NOTIFICATION_DEDUPE_KEY_INDEX_UID,
  objectUniversalIdentifier: SHIFT_NOTIFICATION_OBJECT_UID,
  isUnique: true,
  fields: [
    {
      universalIdentifier: SHIFT_NOTIFICATION_DEDUPE_KEY_INDEX_FIELD_UID,
      fieldUniversalIdentifier: SHIFT_NOTIFICATION_DEDUPE_KEY_FIELD_UID,
    },
  ],
});
