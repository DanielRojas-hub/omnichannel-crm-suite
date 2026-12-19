import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_PAYMENTS_PERSON } from 'src/constants/universal-identifiers';
import { recomputePaymentsOfSubscription } from 'src/logic-functions/handlers/payment-net';

// A subscription that changes customer takes its payments along: each payment
// carries the customer of its subscription (`payment.person`, copied like the
// platform), and this is the other way that customer can change. A payment that
// is born or changes subscription is covered by `sync-payment-net*`. One writer
// still: `recomputePaymentNet`, payment by payment (handlers/payment-net.ts).
//
// `personId` and not `person`: `updatedFields` names the join column of a
// relation (see commission-follow-method). As the app, like the other payment
// syncs: whoever moved the subscription may be an agent. It never logs the
// payload: the subscription still carries the old access fields until #292 is
// migrated.
export default defineLogicFunction({
  universalIdentifier: FN_SYNC_PAYMENTS_PERSON,
  name: 'sync-payments-person',
  description:
    'Gives the payments of a subscription the customer of that subscription when it changes, so the customer page and their conversations list them.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: { eventName: 'subscription.updated', updatedFields: ['personId'] },
  handler: async (payload: DatabaseEventPayload) =>
    recomputePaymentsOfSubscription(new CoreApiClient({ runAs: 'application' }), payload.recordId),
});
