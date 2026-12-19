import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import type { DatabaseEventPayload } from 'twenty-sdk/logic-function';

import { FN_COMMISSION_FOLLOW_METHOD } from 'src/constants/universal-identifiers';
import { reevaluateCommission } from 'src/logic-functions/handlers/reevaluate-commission';
import { settings } from 'src/logic-functions/handlers/settings';

// When the method or the seller ("Registered by") of a payment changes, its
// commission is decided again (handlers/reevaluate-commission.ts). The seller
// is how the owner gives a sale without commission to the employee who made it
// (#226): the event carries no caller into the accrual, so the sale never goes
// to whoever edited the payment.
//
// `employeeId` and not `employee`: `updatedFields` names the join column of a
// relation, as `sync-payment-net` does with `subscriptionId`.
//
// AS THE APP, NOT AS WHOEVER CHANGED THE PAYMENT
// A function fired by a database event carries the token of the person who
// made the change, and that person is often an agent: an agent can read and
// edit payments but not commissions, nor the platform's commission rule. With
// the default client every query here would come back PERMISSION_DENIED.
// `runAs: 'application'` uses the app's own token, which reads both.
export default defineLogicFunction({
  universalIdentifier: FN_COMMISSION_FOLLOW_METHOD,
  name: 'commission-follow-method',
  description:
    'When the method or the seller of an applied payment changes, decides its commission again: accrues it if there is none and the method earns one, in the name of the payment\'s seller; voids a pending one whose method no longer earns; never touches a paid one.',
  timeoutSeconds: 60,
  databaseEventTriggerSettings: { eventName: 'payment.updated', updatedFields: ['method', 'employeeId'] },
  handler: async (payload: DatabaseEventPayload) => {
    const { defaultCommissionRate, commissionMethods, currencyCode, ownerEmail } = settings();

    return reevaluateCommission(new CoreApiClient({ runAs: 'application' }), {
      paymentId: payload.recordId,
      defaultRate: defaultCommissionRate,
      defaultMethods: commissionMethods,
      currencyCode,
      ownerEmail,
    });
  },
});
