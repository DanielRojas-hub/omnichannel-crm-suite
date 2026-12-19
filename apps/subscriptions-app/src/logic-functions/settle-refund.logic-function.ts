import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_SETTLE_REFUND } from 'src/constants/universal-identifiers';
import { resolveCaller } from 'src/logic-functions/handlers/caller';
import { findMemberIdByEmail } from 'src/logic-functions/handlers/owner';
import { isRefund, refundAssignee, settleRefund } from 'src/logic-functions/handlers/refund';
import { settings } from 'src/logic-functions/handlers/settings';

// A payment set to REFUNDED voids its pending commission and leaves the owner
// what is theirs to decide (handlers/refund.ts, #195).
//
// TWO TOKENS
// The work runs as the app: whoever refunds may be an agent, who reads neither
// commissions nor teams. Who gets the task is read with the token the event
// carries, the one of the person who refunded: `currentUser` tells whether they
// handle money (handlers/caller.ts). If they do, the task is theirs — they are
// the owner, or an admin acting as one. If not, it goes to the member of
// OWNER_EMAIL, as the other owner's tasks do (#229).

export default defineLogicFunction({
  universalIdentifier: FN_SETTLE_REFUND,
  name: 'settle-refund',
  description:
    "When a payment is refunded, voids its pending commission and leaves the owner a task, due today, when there is something to decide: a commission already paid, or the time the payment had added to the subscription, which is not taken back by itself.",
  timeoutSeconds: 60,
  databaseEventTriggerSettings: { eventName: 'payment.updated', updatedFields: ['status'] },
  handler: async (payload: DatabaseEventPayload) => {
    if (!isRefund(payload)) return { ok: true, skipped: 'not a refund' };

    const app = new CoreApiClient({ runAs: 'application' });
    const caller = await resolveCaller(payload.workspaceMemberId ?? null);
    const ownerMemberId = await findMemberIdByEmail(app, settings().ownerEmail);

    return settleRefund(app, { paymentId: payload.recordId, assigneeId: refundAssignee(caller, ownerMemberId) });
  },
});
