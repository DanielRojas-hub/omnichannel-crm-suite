import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { FN_DESCRIBE_SUBSCRIPTION, SUBSCRIPTION_OBJECT } from 'src/constants/universal-identifiers';
import { EXPIRING_RECORD, describeSubscription } from 'src/logic-functions/handlers/expiring';
import { asId, readInput } from 'src/logic-functions/handlers/input';

// A workflow that starts from a subscription event only sees the row's own
// columns. This step turns the id into what a message needs: the person, the
// names, the expiry as a date and as time left.
const handler = async (payload: unknown) => {
  const input = readInput(payload);
  const subscriptionId = asId(input.subscription) ?? asId(input.subscriptionId);

  if (!subscriptionId) return { ok: false, error: 'subscription is required', record: null };

  return describeSubscription(new CoreApiClient(), { subscriptionId });
};

export default defineLogicFunction({
  universalIdentifier: FN_DESCRIBE_SUBSCRIPTION,
  name: 'describe-subscription',
  description: 'Returns a subscription with its person, platform, service and expiry, shaped for a notification step.',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/subscriptions/describe-subscription',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Describe subscription',
    icon: 'IconInfoCircle',
    inputSchema: [
      {
        type: 'object',
        properties: {
          subscription: { type: 'record', objectUniversalIdentifier: SUBSCRIPTION_OBJECT, label: 'Subscription' },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          error: { type: 'string', label: 'Error' },
          record: { ...EXPIRING_RECORD, label: 'Subscription' },
        },
      },
    ],
  },
  handler,
});
