import { defineIndex } from 'twenty-sdk/define';

import {
  IDX_PLATFORM_CODE,
  IDX_PLATFORM_CODE_FIELD,
  PLATFORM_CODE_FIELD,
  PLATFORM_OBJECT,
} from 'src/constants/universal-identifiers';

// One platform per code. The sample seeder relies on it to be idempotent.
export default defineIndex({
  universalIdentifier: IDX_PLATFORM_CODE,
  objectUniversalIdentifier: PLATFORM_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_PLATFORM_CODE_FIELD,
      fieldUniversalIdentifier: PLATFORM_CODE_FIELD,
    },
  ],
});
