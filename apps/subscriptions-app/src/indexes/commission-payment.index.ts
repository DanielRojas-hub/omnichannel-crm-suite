import { defineIndex } from 'twenty-sdk/define';

import {
  COMMISSION_OBJECT,
  COMMISSION_PAYMENT_FIELD,
  IDX_COMMISSION_PAYMENT,
  IDX_COMMISSION_PAYMENT_FIELD,
} from 'src/constants/universal-identifiers';

// One commission per payment. A retried "Register commission" step hits this and re-reads instead of paying twice.
export default defineIndex({
  universalIdentifier: IDX_COMMISSION_PAYMENT,
  objectUniversalIdentifier: COMMISSION_OBJECT,
  isUnique: true,
  fields: [
    {
      universalIdentifier: IDX_COMMISSION_PAYMENT_FIELD,
      fieldUniversalIdentifier: COMMISSION_PAYMENT_FIELD,
    },
  ],
});
