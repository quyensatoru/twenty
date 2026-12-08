import { defineIndex } from 'twenty-sdk/define';

import {
  SHIFT_GENERATION_KEY_FIELD_UID,
  SHIFT_GENERATION_KEY_INDEX_FIELD_UID,
  SHIFT_GENERATION_KEY_INDEX_UID,
  SHIFT_OBJECT_UID,
} from '../constants/universal-identifiers';

// Unique on purpose: the tick and a lazy read can generate the same week at
// once, and the second insert of a fixed row must fail instead of doubling it.
// Rows without a key (legacy, non-fixed) never collide: NULLs are distinct.
export default defineIndex({
  universalIdentifier: SHIFT_GENERATION_KEY_INDEX_UID,
  objectUniversalIdentifier: SHIFT_OBJECT_UID,
  isUnique: true,
  fields: [
    {
      universalIdentifier: SHIFT_GENERATION_KEY_INDEX_FIELD_UID,
      fieldUniversalIdentifier: SHIFT_GENERATION_KEY_FIELD_UID,
    },
  ],
});
