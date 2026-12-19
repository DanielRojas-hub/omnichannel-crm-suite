import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { FN_FUNNEL_CHURN } from 'src/constants/universal-identifiers';
import { churn } from 'src/logic-functions/handlers/funnel';
import { asNumber, readInput } from 'src/logic-functions/handlers/input';
import { settings } from 'src/logic-functions/handlers/settings';

// The daily sweep over the customers up for renewal.
const handler = async (payload: unknown) => {
  const input = readInput(payload);

  return churn(new CoreApiClient(), { graceDays: asNumber(input.graceDays) ?? settings().graceDays });
};

// No HTTP route (#218). This sweep takes free parameters (a stale days or grace days
// of 0 moves every customer at once) and a route with isAuthRequired let any session
// call it from the browser console. Workflows and crons run it without a route; to
// try it by hand, use Test on its workflow.
export default defineLogicFunction({
  universalIdentifier: FN_FUNNEL_CHURN,
  name: 'funnel-churn',
  description:
    "Customers with nothing live GRACE_DAYS after their last expiry (Renewal due, or Active because nobody moved them) become Inactive, and their platform's team gets a task dated that day.",
  timeoutSeconds: 120,
  workflowActionTriggerSettings: {
    label: 'Sweep churned renewals',
    icon: 'IconUserOff',
    inputSchema: [
      {
        type: 'object',
        properties: {
          graceDays: { type: 'number', label: 'Grace days after expiry (defaults to the workspace setting)' },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          checked: { type: 'number', label: 'Checked' },
          inactive: { type: 'number', label: 'People set inactive' },
          tasks: { type: 'number', label: 'Tasks created' },
        },
      },
    ],
  },
  handler,
});
