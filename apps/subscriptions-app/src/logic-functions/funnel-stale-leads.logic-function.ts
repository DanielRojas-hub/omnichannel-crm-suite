import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { FN_FUNNEL_STALE_LEADS } from 'src/constants/universal-identifiers';
import { staleLeads } from 'src/logic-functions/handlers/funnel';
import { asNumber, readInput } from 'src/logic-functions/handlers/input';
import { settings } from 'src/logic-functions/handlers/settings';

// The daily sweep over the prospects of the customer funnel.
const handler = async (payload: unknown) => {
  const input = readInput(payload);

  return staleLeads(new CoreApiClient(), { staleDays: asNumber(input.staleDays) ?? settings().leadStaleDays });
};

// No HTTP route (#218). This sweep takes free parameters (a stale days or grace days
// of 0 moves every customer at once) and a route with isAuthRequired let any session
// call it from the browser console. Workflows and crons run it without a route; to
// try it by hand, use Test on its workflow.
export default defineLogicFunction({
  universalIdentifier: FN_FUNNEL_STALE_LEADS,
  name: 'funnel-stale-leads',
  description:
    "Prospects (Lead, Quoted, On trial) that did not move get a follow-up task for their platform's team after LEAD_STALE_DAYS, and are marked Lost after twice that, with a task for the team dated that day.",
  timeoutSeconds: 120,
  workflowActionTriggerSettings: {
    label: 'Sweep stale leads',
    icon: 'IconClockPause',
    inputSchema: [
      {
        type: 'object',
        properties: {
          staleDays: { type: 'number', label: 'Days without movement (defaults to the workspace setting)' },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          checked: { type: 'number', label: 'Checked' },
          tasks: { type: 'number', label: 'Tasks created' },
          lost: { type: 'number', label: 'Marked lost' },
        },
      },
    ],
  },
  handler,
});
