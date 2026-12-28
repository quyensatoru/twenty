import { defineIndex } from 'twenty-sdk/define';

import {
  BONUS_MONTH_MONTH_FIELD_UID,
  BONUS_MONTH_MONTH_INDEX_FIELD_UID,
  BONUS_MONTH_MONTH_INDEX_UID,
  BONUS_MONTH_OBJECT_UID,
} from '../constants/universal-identifiers';

// Unique on purpose: two managers saving a new month at once share one row.
export default defineIndex({
  universalIdentifier: BONUS_MONTH_MONTH_INDEX_UID,
  objectUniversalIdentifier: BONUS_MONTH_OBJECT_UID,
  isUnique: true,
  fields: [
    {
      universalIdentifier: BONUS_MONTH_MONTH_INDEX_FIELD_UID,
      fieldUniversalIdentifier: BONUS_MONTH_MONTH_FIELD_UID,
    },
  ],
});
