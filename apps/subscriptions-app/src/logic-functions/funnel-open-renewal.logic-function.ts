import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { FN_FUNNEL_OPEN_RENEWAL, SUBSCRIPTION_OBJECT } from 'src/constants/universal-identifiers';
import { openRenewal } from 'src/logic-functions/handlers/funnel';
import { FUNNEL_OUTPUT } from 'src/logic-functions/handlers/funnel-output';
import { asId, readInput } from 'src/logic-functions/handlers/input';

// One more step in the expiry-reminder loop.
const handler = async (payload: unknown) => {
  const input = readInput(payload);
  const subscriptionId = asId(input.subscription) ?? asId(input.subscriptionId);

  if (!subscriptionId) return { ok: false, error: 'subscription is required' };

  return openRenewal(new CoreApiClient(), { subscriptionId });
};

export default defineLogicFunction({
  universalIdentifier: FN_FUNNEL_OPEN_RENEWAL,
  name: 'funnel-open-renewal',
  description:
    'A paid subscription about to expire puts its customer in Renewal due, with the platform of the subscription if they had none.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/funnel-open-renewal',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Open renewal opportunity',
    icon: 'IconRefresh',
    inputSchema: [
      {
        type: 'object',
        properties: {
          subscription: { type: 'record', objectUniversalIdentifier: SUBSCRIPTION_OBJECT, label: 'Subscription' },
        },
      },
    ],
    outputSchema: [FUNNEL_OUTPUT],
  },
  handler,
});
