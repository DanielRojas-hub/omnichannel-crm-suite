import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SYNC_PAYMENT_NET_FROM_COMMISSION } from 'src/constants/universal-identifiers';
import { recomputePaymentNet } from 'src/logic-functions/handlers/payment-net';

// A commission born, voided, paid or deleted changes what its payment left and
// what the business keeps: recompute that payment (handlers/payment-net.ts).
//
// `commission.*` and not `commission.upserted`: Twenty emits `upserted` next to
// `created` and `updated`, but only workflows hear it — the listener that
// wakes logic functions handles created, updated, deleted, restored and
// destroyed (`entity-events-to-db.listener.ts`). Measured: with `upserted`
// nothing ran. `*` hears each of those once, and every write here is a no-op
// unless something changed.
export default defineLogicFunction({
  universalIdentifier: FN_SYNC_PAYMENT_NET_FROM_COMMISSION,
  name: 'sync-payment-net-from-commission',
  description:
    "Recomputes the commission and the business amount of a commission's payment when the commission is created, changes (voided, paid) or is deleted.",
  timeoutSeconds: 30,
  databaseEventTriggerSettings: { eventName: 'commission.*' },
  handler: async (payload: DatabaseEventPayload) => {
    const client = new CoreApiClient({ runAs: 'application' });
    // `after` for a birth or a change, `before` for a deletion.
    const properties = payload.properties as { after?: { paymentId?: string | null }; before?: { paymentId?: string | null } } | undefined;
    let paymentId = properties?.after?.paymentId ?? properties?.before?.paymentId ?? null;

    if (!paymentId) {
      const result = await client.query({
        commissions: { __args: { filter: { id: { eq: payload.recordId } }, first: 1 }, edges: { node: { paymentId: true } } },
      });

      paymentId = (result as { commissions?: { edges?: { node: { paymentId?: string | null } }[] } }).commissions?.edges?.[0]?.node.paymentId ?? null;
    }

    return paymentId ? recomputePaymentNet(client, paymentId) : { ok: true, skipped: 'the commission has no payment' };
  },
});
