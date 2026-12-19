import { defineIndex } from 'twenty-sdk/define';

import {
  ACCESS_SUBSCRIPTION_FIELD,
  IDX_ACCESS_SUBSCRIPTION,
  IDX_ACCESS_SUBSCRIPTION_FIELD,
  SUBSCRIPTION_ACCESS_OBJECT,
} from 'src/constants/universal-identifiers';

// One access per subscription. The index counts rows in the trash too: an
// access in the trash blocks a new one, so onboarding restores it instead.
export default defineIndex({
  universalIdentifier: IDX_ACCESS_SUBSCRIPTION,
  objectUniversalIdentifier: SUBSCRIPTION_ACCESS_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_ACCESS_SUBSCRIPTION_FIELD,
      fieldUniversalIdentifier: ACCESS_SUBSCRIPTION_FIELD,
    },
  ],
});
