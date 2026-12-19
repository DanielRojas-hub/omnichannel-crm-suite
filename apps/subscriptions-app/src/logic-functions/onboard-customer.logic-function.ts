import { CoreApiClient } from 'twenty-client-sdk/core';
import {
  HTTPMethod,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
  defineLogicFunction,
} from 'twenty-sdk/define';
import type { LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import {
  FN_ONBOARD_CUSTOMER,
  PLATFORM_OBJECT,
  PRICE_PACKAGE_OBJECT,
  SERVICE_OBJECT,
  SERVICE_PLAN_OBJECT,
} from 'src/constants/universal-identifiers';
import { UNREADABLE_AMOUNT, asAmount, asId, asString, memberOf, readInput } from 'src/logic-functions/handlers/input';
import { required } from 'src/logic-functions/handlers/messages';
import { onboardCustomer } from 'src/logic-functions/handlers/onboard';
import { asMethod } from 'src/logic-functions/handlers/methods';
import { settings } from 'src/logic-functions/handlers/settings';

// "New subscription" in one go: the subscription for the person and, when a
// package was chosen, the first payment. The payment then triggers "Payment
// received" like any other, which is also what turns a lead into a customer.
const handler = async (payload: unknown, context: LogicFunctionExecutionContext) => {
  const input = readInput(payload);
  const personId = asId(input.person) ?? asId(input.personId);
  const platformId = asId(input.platform) ?? asId(input.platformId);
  const serviceId = asId(input.service) ?? asId(input.serviceId);

  if (!personId || !serviceId) {
    return required('person and service are required');
  }

  const amount = asAmount(input.amount);

  if (amount === undefined) return UNREADABLE_AMOUNT;

  return onboardCustomer(new CoreApiClient(), {
    personId,
    platformId,
    serviceId,
    servicePlanId: asId(input.servicePlan) ?? asId(input.servicePlanId),
    accessUser: asString(input.accessUser),
    accessPassword: asString(input.accessPassword),
    payment: {
      pricePackageId: asId(input.pricePackage) ?? asId(input.pricePackageId),
      amount,
      method: asMethod(input.method),
      reference: asString(input.reference),
    },
    workspaceMemberId: memberOf(context),
    currencyCode: settings().currencyCode,
  });
};

export default defineLogicFunction({
  universalIdentifier: FN_ONBOARD_CUSTOMER,
  name: 'onboard-customer',
  description:
    'Creates a subscription to a service for a person (the platform is the service\'s) and, when a package is given, registers the first payment. A pending subscription to the same service is reused instead of duplicated.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/onboard-customer',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Create subscription',
    icon: 'IconUserPlus',
    inputSchema: [
      {
        type: 'object',
        properties: {
          person: {
            type: 'record',
            objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
            label: 'Person',
          },
          service: { type: 'record', objectUniversalIdentifier: SERVICE_OBJECT, label: 'Service' },
          servicePlan: { type: 'record', objectUniversalIdentifier: SERVICE_PLAN_OBJECT, label: 'Plan' },
          pricePackage: { type: 'record', objectUniversalIdentifier: PRICE_PACKAGE_OBJECT, label: 'Package (optional)' },
          platform: { type: 'record', objectUniversalIdentifier: PLATFORM_OBJECT, label: 'Platform (optional, checked against the service)' },
          amount: { type: 'number', label: 'Amount (defaults to the package price)' },
          method: {
            type: 'string',
            label: 'Payment method',
            enum: ['PAYPAL', 'ZELLE', 'CARD', 'CASH', 'TRANSFER', 'OTHER'],
          },
          reference: { type: 'string', label: 'Payment reference' },
          // No access user or password here (#292): a workflow step keeps its
          // input in the run, and credentials must not end up there. The form
          // sends them over the route, which still reads them.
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
          personId: { type: 'string', label: 'Person' },
          personName: { type: 'string', label: 'Customer' },
          firstSubscription: { type: 'boolean', label: 'First subscription of this person' },
          reused: { type: 'boolean', label: 'A pending subscription was reused' },
          subscriptionId: { type: 'string', label: 'Subscription id' },
          paymentId: { type: 'string', label: 'Payment id' },
        },
      },
    ],
  },
  handler,
});
