import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineLogicFunction } from 'twenty-sdk/define';

import { FN_FUNNEL_MOVE, PRICE_PACKAGE_OBJECT } from 'src/constants/universal-identifiers';
import { moveStage } from 'src/logic-functions/handlers/funnel';
import { FUNNEL_OUTPUT } from 'src/logic-functions/handlers/funnel-output';
import { UNREADABLE_AMOUNT, asAmount, asId, asString, readInput } from 'src/logic-functions/handlers/input';
import { required } from 'src/logic-functions/handlers/messages';
import { settings } from 'src/logic-functions/handlers/settings';
import { STAGES, asLostReason, asStage } from 'src/logic-functions/handlers/stages';

// The manual moves of a customer: "Quote sent" (with the package and amount),
// "Mark lost" (with the reason) and any stage set by hand (handlers/funnel.ts).
//
// It takes the person. An opportunity still works — a form left open on a
// card before the funnel moved to the customer sends one — and is read as its
// person, as long as the Opportunity object is active.
const handler = async (payload: unknown) => {
  const input = readInput(payload);
  const personId = asId(input.person) ?? asId(input.personId);
  const opportunityId = asId(input.opportunity) ?? asId(input.opportunityId);
  const stage = asStage(asString(input.stage)?.toUpperCase());

  if ((!personId && !opportunityId) || !stage) return required('a person and a valid stage are required');

  const amount = asAmount(input.amount);

  if (amount === undefined) return UNREADABLE_AMOUNT;

  return moveStage(new CoreApiClient(), {
    personId,
    opportunityId,
    stage,
    pricePackageId: asId(input.pricePackage) ?? asId(input.pricePackageId),
    amount,
    lostReason: asLostReason(input.lostReason),
    currencyCode: settings().currencyCode,
  });
};

export default defineLogicFunction({
  universalIdentifier: FN_FUNNEL_MOVE,
  name: 'funnel-move',
  description:
    'Moves a customer in the funnel: Quoted with the package and amount quoted (kept even when the stage does not move), Lost with a reason (leads only), or any stage set by hand.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/funnel-move',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Move customer in the funnel',
    icon: 'IconArrowRight',
    inputSchema: [
      {
        type: 'object',
        properties: {
          person: { type: 'record', objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier, label: 'Customer' },
          stage: { type: 'string', label: 'Stage', enum: [...STAGES] },
          pricePackage: { type: 'record', objectUniversalIdentifier: PRICE_PACKAGE_OBJECT, label: 'Package quoted (optional)' },
          amount: { type: 'number', label: 'Amount (defaults to the package price)' },
          // No `enum`: an empty one paints its first option, and "Quote sent" read "Lost reason: PRICE".
          lostReason: { type: 'string', label: 'Lost reason (only when lost)' },
        },
      },
    ],
    outputSchema: [FUNNEL_OUTPUT],
  },
  handler,
});
