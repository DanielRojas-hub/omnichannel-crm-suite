import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { FN_APPLY_PAYMENT, PAYMENT_OBJECT } from 'src/constants/universal-identifiers';
import { applyPayment } from 'src/logic-functions/handlers/apply-payment';
import { asId, readInput } from 'src/logic-functions/handlers/input';
import { settings } from 'src/logic-functions/handlers/settings';

// Step 1 of "Payment received": the subscription gets its months.
//
// A workflow step and an HTTP route; not a database-event trigger. The rule
// "a payment extends the subscription" is meant to be *visible* in the
// workflow editor and editable there, so the app ships the action and the
// installer wires it (see manage-automations). The HTTP route exists to
// relaunch a payment by hand when something looks wrong — it is idempotent.
const handler = async (payload: unknown, _context: LogicFunctionExecutionContext) => {
  const input = readInput<{ payment?: unknown; paymentId?: unknown }>(payload);
  const paymentId = asId(input.payment) ?? asId(input.paymentId);

  if (!paymentId) throw new Error('payment is required');

  const { expiryReminderDays, graceDays } = settings();
  const result = await applyPayment(new CoreApiClient(), { paymentId, expiryReminderDays, graceDays });

  // Twenty marks a step as failed only when the executor throws: a returned
  // `{ ok: false }` is a SUCCESS with the error inside, and that is how a
  // payment that could not be applied still showed every step in green (#84).
  // The throw lives here and not in `applyPayment` so the handler keeps its
  // shape for the tests and for whoever reads the result field by field.
  //
  // A skip is not a failure: a PENDING payment returns `ok: true` with
  // `skipped`, and the run stays green so it can be re-run once it is
  // confirmed.
  if (!result.ok) throw new Error(result.error ?? 'the payment could not be applied');

  return result;
};

const MONEY = {
  type: 'object',
  properties: {
    amountMicros: { type: 'number', label: 'Amount (micros)' },
    currencyCode: { type: 'string', label: 'Currency' },
  },
} as const;

export { MONEY };

export default defineLogicFunction({
  universalIdentifier: FN_APPLY_PAYMENT,
  name: 'apply-payment',
  description:
    'Extends the subscription of a confirmed payment by the months of its package: from the current expiry if the subscription is still active, from today if it had lapsed. Idempotent.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/apply-payment',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Apply payment to subscription',
    icon: 'IconRepeat',
    inputSchema: [
      {
        type: 'object',
        properties: {
          payment: { type: 'record', objectUniversalIdentifier: PAYMENT_OBJECT, label: 'Payment' },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          applied: { type: 'boolean', label: 'Applied' },
          alreadyApplied: { type: 'boolean', label: 'Was already applied' },
          error: { type: 'string', label: 'Error' },
          warning: { type: 'string', label: 'Warning' },
          subscriptionId: { type: 'string', label: 'Subscription id' },
          personId: { type: 'string', label: 'Person' },
          customerName: { type: 'string', label: 'Customer name' },
          serviceName: { type: 'string', label: 'Service name' },
          platformName: { type: 'string', label: 'Platform name' },
          amount: { type: 'string', label: 'Amount (number only)' },
          amountFormatted: { type: 'string', label: 'Amount with currency' },
          expiresAt: { type: 'string', label: 'New expiry' },
          expiresOn: { type: 'string', label: 'New expiry (date only)' },
          monthsAdded: { type: 'number', label: 'Months added' },
          becameCustomer: { type: 'boolean', label: 'Became a customer with this payment' },
          isTrial: { type: 'boolean', label: 'Is a trial' },
        },
      },
    ],
  },
  handler,
});
