import { defineIndex } from 'twenty-sdk/define';

import {
  BONUS_DISPUTE_LINE_KEY_FIELD_UID,
  BONUS_DISPUTE_LINE_KEY_INDEX_FIELD_UID,
  BONUS_DISPUTE_LINE_KEY_INDEX_UID,
  BONUS_DISPUTE_OBJECT_UID,
} from '../constants/universal-identifiers';

// Unique on purpose: two answers sent at once must not leave two disputes.
export default defineIndex({
  universalIdentifier: BONUS_DISPUTE_LINE_KEY_INDEX_UID,
  objectUniversalIdentifier: BONUS_DISPUTE_OBJECT_UID,
  isUnique: true,
  fields: [
    {
      universalIdentifier: BONUS_DISPUTE_LINE_KEY_INDEX_FIELD_UID,
      fieldUniversalIdentifier: BONUS_DISPUTE_LINE_KEY_FIELD_UID,
    },
  ],
});
