import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_PAYMENT_NAME } from 'src/constants/universal-identifiers';
import { syncPaymentName } from 'src/logic-functions/handlers/sync-names';

export default defineLogicFunction({
  universalIdentifier: FN_SYNC_PAYMENT_NAME,
  name: 'sync-payment-name',
  description: 'Fills the name of a new payment: package · amount · date.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'payment.created' },
  handler: async (payload: DatabaseEventPayload) => ({
    name: await syncPaymentName(new CoreApiClient(), payload.recordId),
  }),
});
