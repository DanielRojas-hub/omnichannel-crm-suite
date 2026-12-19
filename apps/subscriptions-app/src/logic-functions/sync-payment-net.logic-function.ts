import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_PAYMENT_NET } from 'src/constants/universal-identifiers';
import { recomputePaymentNet } from 'src/logic-functions/handlers/payment-net';

// A payment whose amount, status or subscription changes — or that the
// workflow has just applied — gets its commission, what the business keeps
// and its platform recomputed (handlers/payment-net.ts). `applied` is what
// covers a payment that earned no commission: no commission event would ever
// come for it.
//
// `updated` and not `upserted`: Twenty only honours `updatedFields` on an
// `updated` event (`transform-event-batch-to-event-payloads.ts`); with
// `upserted` this would run on every write to any payment, its own included.
//
// As the app: whoever edited the payment is often an agent, who cannot read
// these fields.
export default defineLogicFunction({
  universalIdentifier: FN_SYNC_PAYMENT_NET,
  name: 'sync-payment-net',
  description:
    'Keeps what a payment left as commission, what the business keeps and its platform up to date when its amount, status or subscription change, or when it is applied.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: {
    eventName: 'payment.updated',
    updatedFields: ['amount', 'status', 'appliedAt', 'subscriptionId'],
  },
  handler: async (payload: DatabaseEventPayload) =>
    recomputePaymentNet(new CoreApiClient({ runAs: 'application' }), payload.recordId),
});
