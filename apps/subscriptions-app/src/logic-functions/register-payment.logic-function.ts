import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import {
  FN_REGISTER_PAYMENT,
  PRICE_PACKAGE_OBJECT,
  SUBSCRIPTION_OBJECT,
} from 'src/constants/universal-identifiers';
import { UNREADABLE_AMOUNT, asAmount, asId, asString, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { required } from 'src/logic-functions/handlers/messages';
import { registerPayment } from 'src/logic-functions/handlers/onboard';
import { asMethod } from 'src/logic-functions/handlers/methods';
import { settings } from 'src/logic-functions/handlers/settings';

// A payment for an existing subscription — a renewal, most of the time. The
// amount defaults to the package price; "Payment received" does the rest.
const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput(payload);
  const subscriptionId = asId(input.subscription) ?? asId(input.subscriptionId);
  const pricePackageId = asId(input.pricePackage) ?? asId(input.pricePackageId);

  if (!subscriptionId || !pricePackageId) {
    return required('subscription and package are required');
  }

  const amount = asAmount(input.amount);

  if (amount === undefined) return UNREADABLE_AMOUNT;

  return registerPayment(new CoreApiClient(), {
    subscriptionId,
    payment: {
      pricePackageId,
      amount,
      method: asMethod(input.method),
      reference: asString(input.reference),
      paidAt: asString(input.paidAt),
      notes: asString(input.notes),
    },
    workspaceMemberId: memberOf(context),
    currencyCode: settings().currencyCode,
  });
};

export default defineLogicFunction({
  universalIdentifier: FN_REGISTER_PAYMENT,
  name: 'register-payment',
  description:
    'Registers a confirmed payment for a subscription with the chosen package. The amount defaults to the package price. The "Payment received" workflow then extends the subscription.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/register-payment',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Register payment',
    icon: 'IconReceipt',
    inputSchema: [
      {
        type: 'object',
        properties: {
          subscription: { type: 'record', objectUniversalIdentifier: SUBSCRIPTION_OBJECT, label: 'Subscription' },
          pricePackage: { type: 'record', objectUniversalIdentifier: PRICE_PACKAGE_OBJECT, label: 'Package' },
          amount: { type: 'number', label: 'Amount (defaults to the package price)' },
          method: {
            type: 'string',
            label: 'Payment method',
            enum: ['PAYPAL', 'ZELLE', 'CARD', 'CASH', 'TRANSFER', 'OTHER'],
          },
          reference: { type: 'string', label: 'Reference' },
          paidAt: { type: 'string', label: 'Paid at (ISO date, defaults to now)' },
          notes: { type: 'string', label: 'Notes', multiline: true },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          error: { type: 'string', label: 'Error' },
          warning: { type: 'string', label: 'Warning' },
          paymentId: { type: 'string', label: 'Payment id' },
          subscriptionId: { type: 'string', label: 'Subscription id' },
        },
      },
    ],
  },
  handler,
});
