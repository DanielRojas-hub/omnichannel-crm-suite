import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { FN_REMIND_COMMISSIONS } from 'src/constants/universal-identifiers';
import { remindCommissions } from 'src/logic-functions/handlers/remind-commissions';
import { settings } from 'src/logic-functions/handlers/settings';

// Once a month: a task per team with commissions pending, assigned to the
// owner named in OWNER_EMAIL (unassigned when nobody is). handlers/remind-commissions.ts.
const handler = async () => remindCommissions(new CoreApiClient(), { ownerEmail: settings().ownerEmail });

// No HTTP route (#218): with isAuthRequired, any session could leave the owner's
// monthly tasks (with each team's pending pool in them) whenever it liked. The
// workflow runs it as an action; to try it by hand, use Test on the workflow.
export default defineLogicFunction({
  universalIdentifier: FN_REMIND_COMMISSIONS,
  name: 'remind-commissions',
  description:
    'Leaves a task per team with pending commissions, assigned to the owner (the OWNER_EMAIL variable) or unassigned. Meant for a monthly workflow.',
  timeoutSeconds: 60,
  workflowActionTriggerSettings: {
    label: 'Remind pending commissions',
    icon: 'IconCash',
    inputSchema: [],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          teams: { type: 'number', label: 'Teams with pending commissions' },
          created: { type: 'number', label: 'Tasks created' },
        },
      },
    ],
  },
  handler,
});
