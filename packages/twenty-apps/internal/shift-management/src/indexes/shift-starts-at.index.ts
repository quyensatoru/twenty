import { defineIndex } from 'twenty-sdk/define';

import {
  SHIFT_OBJECT_UID,
  SHIFT_STARTS_AT_FIELD_UID,
  SHIFT_STARTS_AT_INDEX_FIELD_UID,
  SHIFT_STARTS_AT_INDEX_UID,
} from '../constants/universal-identifiers';

export default defineIndex({
  universalIdentifier: SHIFT_STARTS_AT_INDEX_UID,
  objectUniversalIdentifier: SHIFT_OBJECT_UID,
  fields: [
    {
      universalIdentifier: SHIFT_STARTS_AT_INDEX_FIELD_UID,
      fieldUniversalIdentifier: SHIFT_STARTS_AT_FIELD_UID,
    },
  ],
});
