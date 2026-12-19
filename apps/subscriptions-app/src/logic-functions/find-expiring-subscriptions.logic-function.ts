import { CoreApiClient } from 'twenty-client-sdk/core';
import { HTTPMethod, defineLogicFunction } from 'twenty-sdk/define';

import { FN_FIND_EXPIRING_SUBSCRIPTIONS } from 'src/constants/universal-identifiers';
import { EXPIRING_RECORD, findExpiringSubscriptions } from 'src/logic-functions/handlers/expiring';
import { asBoolean, asNumber, readInput } from 'src/logic-functions/handlers/input';
import { settings } from 'src/logic-functions/handlers/settings';

// Feeds the two reminder workflows: a Search Records turns `subscriptionIds`
// into the subscriptions an ITERATOR walks, each customer is notified, then
// `reminderSentAt` is marked so the next run does not repeat itself.
// "Subscription expiring soon" asks for the paid ones N days ahead; "Trial
// ending" asks for the trials M minutes ahead.
const handler = async (payload: unknown) => {
  const input = readInput<{ days?: unknown; withinMinutes?: unknown; trials?: unknown }>(payload);
  const trials = asBoolean(input.trials) === true;
  const windowMinutes =
    asNumber(input.withinMinutes) ??
    (trials ? settings().trialReminderMinutes : (asNumber(input.days) ?? settings().expiryReminderDays) * 24 * 60);

  return findExpiringSubscriptions(new CoreApiClient(), { windowMinutes, trials });
};

export default defineLogicFunction({
  universalIdentifier: FN_FIND_EXPIRING_SUBSCRIPTIONS,
  name: 'find-expiring-subscriptions',
  description:
    'Lists the active subscriptions that expire within N days, or M minutes, and have not been reminded for this expiry yet. Paid ones by default; `trials: true` lists the free trials instead.',
  timeoutSeconds: 60,
  httpRouteTriggerSettings: {
    path: '/subscriptions/find-expiring',
    httpMethod: HTTPMethod.POST,
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Find expiring subscriptions',
    icon: 'IconAlarm',
    inputSchema: [
      {
        type: 'object',
        properties: {
          days: { type: 'number', label: 'Days ahead (defaults to the workspace setting)' },
          withinMinutes: { type: 'number', label: 'Minutes ahead (overrides days)' },
          trials: { type: 'boolean', label: 'Only trials (default: only paid subscriptions)' },
        },
      },
    ],
    outputSchema: [
      {
        type: 'object',
        properties: {
          ok: { type: 'boolean', label: 'Ok' },
          count: { type: 'number', label: 'How many' },
          records: { type: 'array', label: 'Expiring subscriptions', items: EXPIRING_RECORD },
          subscriptionIds: { type: 'array', label: 'Subscription ids', items: { type: 'string' } },
        },
      },
    ],
  },
  handler,
});
