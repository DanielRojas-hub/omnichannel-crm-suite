import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_PAYMENT_NET_ON_CREATE } from 'src/constants/universal-identifiers';
import { recomputePaymentNet } from 'src/logic-functions/handlers/payment-net';

// A payment born already applied — a row imported with its history, or created
// through the API with `appliedAt` — never gets an update of the fields
// `sync-payment-net` watches, and "Payment received" skips it. It stayed with
// no commission nor net, and the owner's sums skipped it (#230): "the business
// keeps" came out lower than what came in minus the commissions.
//
// So its money is worked out when it is born, too. For a payment the workflow
// will apply, this is early and harmless: the net it writes is corrected when
// the commission arrives, as always. As the app, like `sync-payment-net`.
export default defineLogicFunction({
  universalIdentifier: FN_SYNC_PAYMENT_NET_ON_CREATE,
  name: 'sync-payment-net-on-create',
  description:
    'Works out what a new payment left as commission, what the business keeps and its platform, so that a payment created already applied, like an imported one, has them too.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'payment.created' },
  handler: async (payload: DatabaseEventPayload) =>
    recomputePaymentNet(new CoreApiClient({ runAs: 'application' }), payload.recordId),
});
