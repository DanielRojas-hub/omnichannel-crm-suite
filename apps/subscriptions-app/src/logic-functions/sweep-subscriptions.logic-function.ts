import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import { FN_SWEEP_SUBSCRIPTIONS } from 'src/constants/universal-identifiers';
import { sweepSubscriptions } from 'src/logic-functions/handlers/expiring';

// ACTIVE with an expiry in the past becomes EXPIRED. A trial that ends without
// a purchase also leaves a task for the platform's team (#229, #312).
//
// This one ships as a cron, unlike the business flows: it is data hygiene, it
// has to run whether or not the owner installed the workflows, and the cron
// travels with the app while a workflow does not. Every five minutes, so a
// two-hour trial expires on time; the status change it writes is what the
// "Subscription expired" workflow listens to. The HTTP route is for
// relaunching it by hand.
//
// Cron triggers run in the worker, HTTP routes in the server — the trap the
// Chat app documents in `chat-sla-sweep`. In this stack the worker shares the
// server's network namespace, so `TWENTY_API_URL` resolves in both.
const handler = async () => sweepSubscriptions(new CoreApiClient());

// No HTTP route (#218). This sweep takes free parameters (a stale days or grace days
// of 0 moves every customer at once) and a route with isAuthRequired let any session
// call it from the browser console. Workflows and crons run it without a route; to
// try it by hand, use Test on its workflow.
export default defineLogicFunction({
  universalIdentifier: FN_SWEEP_SUBSCRIPTIONS,
  name: 'sweep-subscriptions',
  description:
    'Marks as EXPIRED every active subscription whose expiry is in the past, and leaves a task dated that day when a trial ends without a purchase. Runs every five minutes; the status change triggers the "Subscription expired" workflow.',
  timeoutSeconds: 120,
  cronTriggerSettings: { pattern: '*/5 * * * *' },
  workflowActionTriggerSettings: {
    label: 'Expire lapsed subscriptions',
    icon: 'IconCalendarOff',
    inputSchema: [],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          checked: { type: 'number', label: 'Checked' },
          expired: { type: 'number', label: 'Expired' },
          expiredRecords: {
            type: 'array',
            label: 'Expired subscriptions',
            items: {
              type: 'object',
              properties: {
                subscriptionId: { type: 'string', label: 'Subscription id' },
                subscriptionName: { type: 'string', label: 'Subscription' },
                personId: { type: 'string', label: 'Person' },
                customerName: { type: 'string', label: 'Customer' },
                serviceName: { type: 'string', label: 'Service' },
                platformName: { type: 'string', label: 'Platform' },
                expiresAt: { type: 'string', label: 'Expired at' },
                expiresOn: { type: 'string', label: 'Expired on (date only)' },
              },
            },
          },
        },
      },
    ],
  },
  handler,
});
