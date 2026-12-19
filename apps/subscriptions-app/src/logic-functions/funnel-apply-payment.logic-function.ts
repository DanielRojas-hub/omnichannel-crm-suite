import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { FN_FUNNEL_APPLY_PAYMENT, PAYMENT_OBJECT } from 'src/constants/universal-identifiers';
import { applyPaymentToFunnel } from 'src/logic-functions/handlers/funnel';
import { FUNNEL_OUTPUT } from 'src/logic-functions/handlers/funnel-output';
import { asId, readInput } from 'src/logic-functions/handlers/input';
import { settings } from 'src/logic-functions/handlers/settings';

// Runs on `payment.updated` when `appliedAt` is filled by "Payment received".
// That step already moved the customer (apply-payment), so this one usually
// finds nothing to do; it covers a payment applied some other way.
const handler = async (payload: unknown) => {
  const input = readInput(payload);
  const paymentId = asId(input.payment) ?? asId(input.paymentId);

  if (!paymentId) return { ok: false, error: 'payment is required' };

  const { expiryReminderDays, graceDays } = settings();

  return applyPaymentToFunnel(new CoreApiClient(), { paymentId, expiryReminderDays, graceDays });
};

export default defineLogicFunction({
  universalIdentifier: FN_FUNNEL_APPLY_PAYMENT,
  name: 'funnel-apply-payment',
  description:
    'An applied payment moves its customer in the funnel: $0 puts a prospect on trial, money makes them Active (a customer up for renewal of something else stays there).',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/funnel-apply-payment',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Move funnel after a payment',
    icon: 'IconCoin',
    inputSchema: [
      {
        type: 'object',
        properties: {
          payment: { type: 'record', objectUniversalIdentifier: PAYMENT_OBJECT, label: 'Payment' },
        },
      },
    ],
    outputSchema: [FUNNEL_OUTPUT],
  },
  handler,
});
