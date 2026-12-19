import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { FN_FUNNEL_MOVE_BY_SUBSCRIPTION, SUBSCRIPTION_OBJECT } from 'src/constants/universal-identifiers';
import { moveBySubscription } from 'src/logic-functions/handlers/funnel';
import { FUNNEL_OUTPUT } from 'src/logic-functions/handlers/funnel-output';
import { asId, asString, readInput } from 'src/logic-functions/handlers/input';

// Runs when a subscription turns EXPIRED.
const handler = async (payload: unknown) => {
  const input = readInput(payload);
  const subscriptionId = asId(input.subscription) ?? asId(input.subscriptionId);
  const stage = asString(input.stage)?.toUpperCase();

  if (!subscriptionId) return { ok: false, error: 'subscription is required' };
  if (stage !== 'AT_RISK' && stage !== 'CHURNED' && stage !== 'WON') return { ok: false, error: 'stage must be AT_RISK, CHURNED or WON' };

  return moveBySubscription(new CoreApiClient(), { subscriptionId, stage });
};

export default defineLogicFunction({
  universalIdentifier: FN_FUNNEL_MOVE_BY_SUBSCRIPTION,
  name: 'funnel-move-by-subscription',
  description:
    'Moves the customer of a subscription: AT_RISK (it lapsed) to Renewal due, CHURNED to Inactive, WON to Active. The values are the old card stages, kept for the workflows.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/funnel-move-by-subscription',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Move opportunity of a subscription',
    icon: 'IconAlertTriangle',
    inputSchema: [
      {
        type: 'object',
        properties: {
          subscription: { type: 'record', objectUniversalIdentifier: SUBSCRIPTION_OBJECT, label: 'Subscription' },
          stage: { type: 'string', label: 'Stage', enum: ['AT_RISK', 'CHURNED', 'WON'] },
        },
      },
    ],
    outputSchema: [FUNNEL_OUTPUT],
  },
  handler,
});
