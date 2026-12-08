import { defineIndex } from 'twenty-sdk/define';

import {
  APP_REVIEW_EXTERNAL_ID_FIELD_UID,
  APP_REVIEW_EXTERNAL_ID_INDEX_FIELD_UID,
  APP_REVIEW_EXTERNAL_ID_INDEX_UID,
  APP_REVIEW_OBJECT_UID,
} from '../constants/universal-identifiers';

// Unique on purpose: the cron and "Đồng bộ ngay" can read the same email at
// once, and the second insert must fail instead of duplicating the review.
export default defineIndex({
  universalIdentifier: APP_REVIEW_EXTERNAL_ID_INDEX_UID,
  objectUniversalIdentifier: APP_REVIEW_OBJECT_UID,
  isUnique: true,
  fields: [
    {
      universalIdentifier: APP_REVIEW_EXTERNAL_ID_INDEX_FIELD_UID,
      fieldUniversalIdentifier: APP_REVIEW_EXTERNAL_ID_FIELD_UID,
    },
  ],
});
